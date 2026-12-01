// Connect the already-approved peer lifecycle to the active read-only
// presentation adapter. Actual UI calls these functions on the same origin.
import {startTvReceiver,claimTvReceiver} from './f5-tv-peer.mjs';
import {createTvPresentationSource,createTvPresentationProjection} from './f5-tv-presentation.mjs';

export async function openTvPresentationReceiver({
 onInvitation,onVerification,onReady,onClosed,onSelection,onClear,onCommand,onError,
 signalRequest,makePeer,createUrl,revokeUrl
}={}){
 let projection=null,session=null;
 const peer=await startTvReceiver({signalRequest,makePeer,onInvitation,
  onVerification(code,connected){
   session=connected;
   projection=createTvPresentationProjection({peer:connected,onSelection,onClear,onCommand,onError,createUrl,revokeUrl});
   onVerification?.(code,()=>connected.confirm());
  },
  onMessage(data){if(projection)projection.receive(data);else session?.close()},
  onReady(){onReady?.(projection.library)},
  onClosed(){projection?.dispose();projection=null;onClosed?.()}
 });
 session=peer;
 return {close:()=>peer.close(),get approved(){return peer.approved}};
}

export async function openTvPresentationController(qr,{
 library,isCurrent,onVerification,onReady,onClosed,onError,signalRequest,makePeer
}={}){
 let source=null,session=null;
 const peer=await claimTvReceiver(qr,{signalRequest,makePeer,
  onVerification(code,connected){
   session=connected;
   source=createTvPresentationSource({peer:connected,library,isCurrent,onError});
   onVerification?.(code,()=>connected.confirm());
  },
  onMessage(data){if(source)source.receive(data);else session?.close()},
  onReady(){onReady?.()},
  onClosed(){source?.dispose();source=null;onClosed?.()}
 });
 session=peer;
 const active=()=>{if(!source||!peer.approved)throw Error('TV_CONNECTION_UNAVAILABLE');return source};
 return {close:()=>peer.close(),get approved(){return peer.approved},
  select:id=>active().select(id),clear:()=>active().clear(),command:name=>active().command(name)};
}
