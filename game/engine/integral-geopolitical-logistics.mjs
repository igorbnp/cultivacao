/** A legal departure restriction overlays physical topology. It never
 * opens/closes natural portals, changes an already-entered edge, or reveals
 * destination state to a remote observer. Pure reads preserve older saves. */
const list=x=>Array.isArray(x)?x:Object.values(x??{});
const regionOf=site=>typeof site==='string'?site.split('-d')[0]:null;
export function geopoliticalDepartureOrder(s,{route,fromRegion,fromSite,mode='travel',resource,day=s.day}={}){
 const region=fromRegion??regionOf(fromSite),polity=s.regions?.[region]?.polity;
 if(!polity||!route||!s.geopolitics?.orders)return null;
 const r=typeof route==='string'?s.routes?.[route]:route,routeId=typeof route==='string'?route:route?.id;
 if(!routeId)return null;
 return list(s.geopolitics.orders).find(o=>{
  if(o.status!=='active'||o.polity!==polity||(o.route??o.gate)!==routeId||o.issuedAt>day||o.endsAt<=day)return false;
  if(o.scope==='market')return ['shipment','courier-cargo','freight'].includes(mode)&&(!o.resource||o.resource===resource);
  if(o.scope==='gate')return r?.kind==='world-gate';
  if(o.scope==='road')return r?.kind!=='world-gate';
  return false;
 })??null;
}
export const geopoliticalDepartureBlocked=(s,o)=>!!geopoliticalDepartureOrder(s,o);
export function localRestriction(s,order){return order?{id:order.id,scope:order.scope,endsAt:order.endsAt,authority:order.authority}:null;}
