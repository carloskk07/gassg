// Candidate composition for a dedicated child of the authenticated Studio.
// Not included in official portal assets. Explicit activation remains separate.
import {createStudioExtraCustomerTransport} from './studio-extra-customer-transport-v1.mjs';
import {mountExtraWorkspace} from './studio-extra-workspace-ui-candidate.mjs';
export function mountStudioExtraCustomer(root,{enabled=false,available,currentAccount,liveInvoke,requestId,confirmAction,downloadHtml}){
 const inactive=Object.freeze({mounted:false,refresh(){},hasUnsaved:()=>false,dispose(){}});
 if(enabled!==true||!root?.isConnected||typeof available!=='function'||available()!==true)return inactive;
 let closed=false;
 const transport=createStudioExtraCustomerTransport({enabled:true,currentAccount,liveInvoke,available:()=>!closed&&root.isConnected&&available()===true});
 if(!transport.currentAccount()){transport.dispose();return inactive;}
 const view=mountExtraWorkspace(root,{enabled:true,currentAccount:transport.currentAccount,invoke:transport.invoke,requestId,confirmAction,downloadHtml});
 function dispose(){if(closed)return;closed=true;transport.dispose();view.dispose();}
 return Object.freeze({mounted:true,
  refresh(){if(closed)return;if(!root.isConnected||available()!==true){dispose();return;}view.refresh();},
  hasUnsaved:()=>!closed&&view.hasUnsaved()===true,
  dispose
 });
}
