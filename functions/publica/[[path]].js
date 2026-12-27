// Customer hosted pages, reachable only after the explicit build routing gate.
// Same non-secret publishable key as the existing free Studio publication.
import {createPublicaHostedRoute} from '../../scripts/studio-publica-route-v1.mjs';
const PUBLIC_KEY='sb_publishable_3FLGyrWHrUZ5vQc59Iowug_pekOZ9u_';
const route=createPublicaHostedRoute({publicKey:PUBLIC_KEY,timeoutMs:5000});
export function onRequest(context){return route(context.request,{waitUntil:promise=>context.waitUntil(promise)});}
