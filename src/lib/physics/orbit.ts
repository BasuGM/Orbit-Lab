// Distances in km, times in seconds. Positive angle points away from Earth.
export const R = 6371, MU = 398600.4418
export const presets = {ISS:400, Hubble:530, Starlink:550, GPS:20200, GEO:35786}
export function speeds(altitude:number, mass=1) {
  if (!Number.isFinite(altitude+mass) || altitude<0 || mass<=0) throw RangeError()
  const circular=Math.sqrt(MU*mass/(R+altitude))
  return {circular,escape:circular*Math.SQRT2}
}
export function analyze(altitude:number, velocity:number, angle=0, mass=1) {
  const {circular,escape}=speeds(altitude,mass)
  if (!Number.isFinite(velocity+angle)||velocity<0||Math.abs(angle)>90) throw RangeError()
  const r=R+altitude, mu=MU*mass, a=angle*Math.PI/180
  const h=r*velocity*Math.cos(a), q=1-(velocity/escape)**2
  const eccentricity=Math.hypot(h*h/(mu*r)-1,h*velocity*Math.sin(a)/mu)
  const peri=h*h/(mu*(1+eccentricity))
  const bound=q>1e-12, axis=bound?r/(2*q):null
  const hits=peri<=R && (bound || angle<0)
  const kind=hits?'impact':!bound?(q< -1e-12?'hyperbolic':'parabolic'):
    eccentricity<1e-7?'circular':'elliptical'
  return {kind,circular,escape,eccentricity,acceleration:1000*mu/r**2,
    periAltitude:peri-R,apoAltitude:axis===null?null:axis*(1+eccentricity)-R,
    period:axis===null||hits?null:2*Math.PI*Math.sqrt(axis**3/mu)}
}
