// Hosted creations are only reachable when the Customer _routes.json opts in.
// The public key is the same non-secret publishable key as js/backend.js.
// Do not forward visitor credentials or permit an environment-supplied URL.
import {createStudioHostedRoute} from '../../scripts/studio-public-route-v1.mjs';
const PUBLIC_KEY='sb_publishable_3FLGyrWHrUZ5vQc59Iowug_pekOZ9u_';
const route=createStudioHostedRoute({publicKey:PUBLIC_KEY});
export function onRequest(context){return route(context.request);}
