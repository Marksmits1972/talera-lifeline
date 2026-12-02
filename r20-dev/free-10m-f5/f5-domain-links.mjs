// TALERA Free: explicit user-facing domain contract. No new origin, route,
// account, storage or access permission is enabled by this module.
// The existing exact /s/<43> redirect and existing Worker remain authoritative.
export const LEGACY_WELCOME_URL='https://talera-website.pages.dev/welkom/';
export const CUSTOM_WELCOME_URL='https://talera.app/welkom/';
// Owner approved the exact public welcome page and eight public images on
// 02 December 2026; the app origin and return/claim route remain unchanged.
export const WELCOME_URL=CUSTOM_WELCOME_URL;

// Self-contained: this identical function is embedded into the browser
// share adapter and used for server Open Graph metadata. Do not map a new
// app hostname until its redirect target and migration are approved.
export function publicGuestUrl(origin,pathname){
 return origin==='https://talera-free-f5-storage-qa-20261109.mark-a39.workers.dev'&&
        /^\/s\/[A-Za-z0-9_-]{43}$/.test(pathname)
  ?'https://talera.app'+pathname:origin+pathname;
}

export function rewriteWelcomeLink(source,selected=WELCOME_URL){
 if(selected!==LEGACY_WELCOME_URL&&selected!==CUSTOM_WELCOME_URL)
  throw Error('TALERA_WELCOME_ORIGIN_NOT_APPROVED');
 if(typeof source!=='string'||source.split(LEGACY_WELCOME_URL).length!==2)
  throw Error('TALERA_WELCOME_SOURCE_DRIFT');
 return source.replace(LEGACY_WELCOME_URL,selected);
}

// Remove only the exact inherited obsolete design-worker metadata from
// served F5 references. Keep all actual approved icons and media unchanged.
// The authorized guest response generates its own current preview.
export const LEGACY_DESIGN_OG_IMAGE='https://talera-design-cleanup-fase1-test-20261107.mark-a39.workers.dev/talera-brand-v3-512.png';
export function stripLegacyDesignOpenGraph(html){
 if(typeof html!=='string')throw Error('TALERA_REFERENCE_HTML_MISSING');
 const tag='<meta property="og:image" content="'+LEGACY_DESIGN_OG_IMAGE+'">';
 const output=html.replaceAll(tag,'');
 if(output.includes(LEGACY_DESIGN_OG_IMAGE))
  throw Error('TALERA_LEGACY_PREVIEW_SOURCE_DRIFT');
 return output;
}
