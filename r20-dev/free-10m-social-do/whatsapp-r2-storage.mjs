// Private per-share R2 media. Only FreeSocialMemory calls this after its
// owner/browser authority checks. No URL, raw capability, local ID or name
// is sent to R2. SQLite contains a durable write intent BEFORE each put.
export const WHATSAPP_UPLOAD_IDLE_MS=60*60*1000;
const HASH=/^[a-f0-9]{64}$/;
const KIND=/^(?:photo|photo-full|audio|video|preview|asset-\d{1,2}-\d{1,2}|poster-\d{1,2})$/;
const MIME=/^(image\/(?:jpeg|png|webp|gif|heic|heif)|video\/(?:mp4|webm|quicktime)|audio\/(?:mpeg|mp4|webm|ogg|wav|x-m4a|aac|aiff|x-aiff))$/;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');

export class WhatsAppR2Store {
 constructor(storage,bucket){
  const sql=this.sql=storage.sql;this.storage=storage;this.bucket=bucket;
  sql.exec('CREATE TABLE IF NOT EXISTS whatsapp_r2_shares (token_hash TEXT PRIMARY KEY, upload_deadline INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS whatsapp_r2_media (token_hash TEXT NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, n INTEGER NOT NULL, sha256 TEXT NOT NULL, ready INTEGER NOT NULL, PRIMARY KEY(token_hash,kind))');
 }
 has(hash){return !!this.sql.exec('SELECT 1 FROM whatsapp_r2_shares WHERE token_hash=?',hash).toArray()[0]}
 begin(hash,expires){
  this.requireBucket();
  this.sql.exec('INSERT INTO whatsapp_r2_shares(token_hash,upload_deadline) VALUES (?,?)',hash,Math.min(expires,Date.now()+WHATSAPP_UPLOAD_IDLE_MS));
 }
 requireBucket(){if(!this.bucket?.put||!this.bucket?.get||!this.bucket?.delete)throw Error('WHATSAPP_R2_BINDING_REQUIRED');return this.bucket}
 key(hash,kind){if(!HASH.test(hash)||!KIND.test(kind))throw Error('INVALID_R2_KEY');return 'wa/v1/'+hash+'/'+kind}
 row(hash,kind){return this.sql.exec('SELECT kind,mime,n,sha256,ready FROM whatsapp_r2_media WHERE token_hash=? AND kind=?',hash,kind).toArray()[0]}
 ready(hash,kind){const row=this.row(hash,kind);return row?.ready===1?row:null}
 kinds(hash){return this.sql.exec('SELECT kind FROM whatsapp_r2_media WHERE token_hash=? AND ready=1',hash).toArray().map(r=>r.kind)}
 checkUploading(hash,kind=null){
  const row=this.sql.exec('SELECT upload_deadline FROM whatsapp_r2_shares WHERE token_hash=?',hash).toArray()[0];
  const sealed=!!this.sql.exec('SELECT 1 FROM share_manifest WHERE token_hash=?',hash).toArray()[0];
  if(sealed){
   // Preserve the existing owner-authorized scalar media endpoints (used
   // by cached clients and the legacy range contract); never change a
   // committed manifest chunk, poster or preview after browser claim.
   if(['video','audio','photo-full'].includes(kind))return;
   throw Error('SHARE_ALREADY_COMPLETE');
  }
  if(!row||row.upload_deadline<=Date.now())throw Error('SHARE_UPLOAD_EXPIRED');
 }
 async put(hash,kind,mime,bytes,expires){
  this.checkUploading(hash,kind);
  const bucket=this.requireBucket(),key=this.key(hash,kind);
  if(!MIME.test(mime)||!(bytes instanceof Uint8Array)||!bytes.byteLength||bytes.byteLength>1800000)throw Error('INVALID_SHARE_MEDIA');
  const previous=this.row(hash,kind);
  if(!previous&&kind.startsWith('asset-')&&this.sql.exec("SELECT COUNT(*) AS n FROM whatsapp_r2_media WHERE token_hash=? AND kind LIKE 'asset-%'",hash).toArray()[0].n>=192)throw Error('SHARE_TOTAL_PART_LIMIT');
  const total=this.sql.exec('SELECT COALESCE(SUM(n),0) AS n FROM whatsapp_r2_media WHERE token_hash=?',hash).toArray()[0]?.n||0;
  // Same original 96 MiB source+poster budget; legacy optional media and
  // consented thumbnail have separate existing limits, not new capacity.
  const counted=/^(asset-|poster-)/.test(kind);
  const originals=this.sql.exec("SELECT COALESCE(SUM(n),0) AS n FROM whatsapp_r2_media WHERE token_hash=? AND (kind LIKE 'asset-%' OR kind LIKE 'poster-%')",hash).toArray()[0]?.n||0;
  if(counted&&originals-(previous?.n||0)+bytes.byteLength>96*1048576||
     total-(previous?.n||0)+bytes.byteLength>96*1048576+5*1800000)throw Error('SHARE_TOTAL_SIZE_LIMIT');
  const sha256=hex(await crypto.subtle.digest('SHA-256',bytes));
  this.sql.exec('UPDATE whatsapp_r2_shares SET upload_deadline=? WHERE token_hash=?',Math.min(expires,Date.now()+WHATSAPP_UPLOAD_IDLE_MS),hash);
  if(previous?.ready===1&&previous.sha256===sha256&&previous.mime===mime&&previous.n===bytes.byteLength)return {ok:true,stored:true};
  this.sql.exec('INSERT INTO whatsapp_r2_media(token_hash,kind,mime,n,sha256,ready) VALUES (?,?,?,?,?,0) ON CONFLICT(token_hash,kind) DO UPDATE SET mime=excluded.mime,n=excluded.n,sha256=excluded.sha256,ready=0',
    hash,kind,mime,bytes.byteLength,sha256);
  // R2 checks the provided checksum during upload; no readback or duplicate
  // media storage is needed for proof. Failed/ambiguous puts retain intent.
  if(this.storage.sync)await this.storage.sync();
  const uploaded=await bucket.put(key,bytes,{sha256,httpMetadata:{contentType:mime,cacheControl:'private, no-store'},storageClass:'Standard'});
  if(!uploaded||uploaded.size!==bytes.byteLength||!uploaded.checksums?.sha256||hex(uploaded.checksums.sha256)!==sha256)throw Error('R2_UPLOAD_NOT_VERIFIED');
  this.sql.exec('UPDATE whatsapp_r2_media SET ready=1 WHERE token_hash=? AND kind=?',hash,kind);
  return {ok:true,stored:true};
 }
 async read(hash,kind){
  const row=this.ready(hash,kind);
  if(!row)return null;
  const object=await this.requireBucket().get(this.key(hash,kind));
  if(!object||object.size!==row.n||!object.checksums?.sha256||hex(object.checksums.sha256)!==row.sha256)return null;
  const bytes=new Uint8Array(await object.arrayBuffer());
  return bytes.length===row.n?{mime:row.mime,bytes}:null;
 }
 markUndeclared(hash,document){
  const expected=new Set(document.items.flatMap((item,index)=>Array.from({length:item.parts},(_,part)=>'asset-'+index+'-'+part)));
  for(const poster of document.posters||[])expected.add('poster-'+poster.mediaIndex);
  if(document.compactPreview?.photo)expected.add('preview');
  const rows=this.sql.exec("SELECT kind FROM whatsapp_r2_media WHERE token_hash=? AND (kind LIKE 'asset-%' OR kind LIKE 'poster-%' OR kind='preview')",hash).toArray();
  for(const {kind} of rows)if(!expected.has(kind))this.sql.exec('UPDATE whatsapp_r2_media SET ready=-1 WHERE token_hash=? AND kind=?',hash,kind);
 }
 nextExpiry(){
  if(this.sql.exec('SELECT 1 FROM whatsapp_r2_media WHERE ready=-1 LIMIT 1').toArray().length)return Date.now();
  return this.sql.exec('SELECT MIN(CASE WHEN s.revoked_at IS NOT NULL OR s.expires_at<=? THEN ? WHEN m.document IS NULL THEN MIN(s.expires_at,r.upload_deadline) ELSE s.expires_at END) AS next FROM whatsapp_r2_shares r JOIN shares s ON s.token_hash=r.token_hash LEFT JOIN share_manifest m ON m.token_hash=r.token_hash',Date.now(),Date.now()).toArray()[0]?.next;
 }
 // Only expired/revoked/abandoned share keys are removed. A failed delete
 // never erases the durable journal, and repeat DELETE is idempotent.
 async cleanup(){
  const time=Date.now();
  this.sql.exec('UPDATE shares SET revoked_at=? WHERE revoked_at IS NULL AND token_hash IN (SELECT r.token_hash FROM whatsapp_r2_shares r LEFT JOIN share_manifest m ON m.token_hash=r.token_hash WHERE m.document IS NULL AND r.upload_deadline<=?)',time,time);
  const due=this.sql.exec('SELECT r.token_hash FROM whatsapp_r2_shares r JOIN shares s ON s.token_hash=r.token_hash WHERE s.revoked_at IS NOT NULL OR s.expires_at<=?',time).toArray();
  let failed=false;
  const dueHashes=new Set(due.map(r=>r.token_hash));
  const garbage=this.sql.exec('SELECT token_hash,kind FROM whatsapp_r2_media WHERE ready=-1 LIMIT 200').toArray().filter(r=>!dueHashes.has(r.token_hash));
  if(garbage.length){
   try{await this.requireBucket().delete(garbage.map(r=>this.key(r.token_hash,r.kind)));
    for(const r of garbage)this.sql.exec('DELETE FROM whatsapp_r2_media WHERE token_hash=? AND kind=? AND ready=-1',r.token_hash,r.kind);
   }catch{failed=true}
  }
  // Bounded alarms: an account may have several shares of the same memory.
  for(const {token_hash:hash} of due.slice(0,20)){
   const keys=this.sql.exec('SELECT kind FROM whatsapp_r2_media WHERE token_hash=?',hash).toArray().map(r=>this.key(hash,r.kind));
   try{
    for(let i=0;i<keys.length;i+=1000)await this.requireBucket().delete(keys.slice(i,i+1000));
    this.sql.exec('DELETE FROM whatsapp_r2_media WHERE token_hash=?',hash);
    this.sql.exec('DELETE FROM whatsapp_r2_shares WHERE token_hash=?',hash);
   }catch{failed=true}
  }
  return !failed;
 }
}
