// Use the approved Studio release convention for the receiver read flag.
// Only this project's absent switches inherit the release decision. Never
// substitute a seller, token or nonempty override. SQL gates are independent.
/** @param {(key:string)=>string|undefined} read */
export function publicaRuntime(read){
 const official=(read('SUPABASE_URL')||'').replace(/\/$/,'')==='https://lgugwujpunhslavewffd.supabase.co';
 const enabled=key=>{
  const setting=read(key);
  return setting===undefined?official:setting==='true';
 };
 const receiverEnv=key=>key==='STUDIO_PREMIUM_PROVIDER_READ_ENABLED'?String(enabled(key)):read(key);
 return Object.freeze({official,enabled,receiverEnv});
}
