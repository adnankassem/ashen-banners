#version 300 es
precision highp float;
in vec2 uv;
uniform mat4 inverseVP;
uniform vec3 eye;
uniform float time;
out vec4 frag;
float hash(vec2 p){vec3 v=fract(p.xyx*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float field(vec2 p){
    float a=.52,s=0.;
    for(int i=0;i<6;i++){s+=a*noise(p);a*=.51;p=mat2(1.6,-1.3,1.3,1.6)*p;}
    return s;
}
vec3 sky(vec3 ray){
    float sun=max(dot(ray,normalize(vec3(-.68,.62,.52))),0.);
    vec3 c=mix(vec3(.77,.91,1.06),vec3(.10,.32,.68),smoothstep(0.,.86,ray.y));
    float cloud=field(ray.xz*2.3/(.16+abs(ray.y))+time*.002);
    c=mix(c,vec3(1.65,1.63,1.59),smoothstep(.46,.76,cloud)*smoothstep(.0,.25,ray.y));
    return c+vec3(1.,.72,.42)*(.8*pow(sun,9.)+5.*pow(sun,300.)+150.*smoothstep(.99994,.99998,sun));
}
void main(){
    vec4 q=inverseVP*vec4(uv*2.-1.,1.,1.);
    vec3 ray=normalize(q.xyz/q.w-eye);
    vec3 c;
    if(ray.y<0.){
        float dist=(-.5-eye.y)/ray.y;
        vec2 p=(eye+dist*ray).xz;
        float ripple=field(p*vec2(2.,8.)+time*.66)-.5;
        vec3 N=normalize(vec3(.08*ripple,1.,.32*ripple));
        c=mix(vec3(.025,.14,.136),sky(reflect(ray,N)),.06+.94*pow(1.-abs(dot(ray,N)),5.));
        c=mix(c,vec3(.43,.59,.77),1.-exp(-dist*.018));
    }else c=sky(ray);
    frag=vec4(c,1.);
}
