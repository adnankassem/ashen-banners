#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 p,n,tint,coat;
in vec2 uv;
uniform vec3 eye;
uniform mat4 light;
uniform sampler2D paint,bumps,sunDepth,bounce,flux,face;
uniform highp int material;
uniform float gi;
out vec4 frag;
const vec3 L=normalize(vec3(-.68,.62,.52));
// Trace the reflection through the sun-visible surfaces. Reject large depth
// discontinuities so a missed intersection falls back to sky irradiance.
vec3 reflection(vec3 R,vec3 sky){
    vec3 start=(light*vec4(p,1.)).xyz*.5+.5;
    vec3 stepRay=(light*vec4(R,0.)).xyz*.5;
    for(int i=1;i<=12;i++){
        float t=float(i);
        vec3 q=start+stepRay*(.055+.028*t*t);
        if(any(greaterThanEqual(abs(q.xy-.5),vec2(.499)))) break;
        ivec2 cell=ivec2(q.xy*vec2(textureSize(sunDepth,0)));
        float dz=(q.z-texelFetch(sunDepth,cell,0).r)*60.;
        if(abs(dz)<.04+.012*t){
            vec3 normal=texelFetch(face,cell,0).rgb*2.-1.;
            if(dot(normal,R)<-.2) return mix(sky,texelFetch(flux,cell,0).rgb,.68);
        }
    }
    return sky;
}
float speckle(vec3 v){
    v=fract(v*.1031);
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}

float visibility(vec3 N){
    vec3 q=(light*vec4(p+N*.013,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q.xy-.5),vec2(.498)))) return 1.;
    float visibility=0.;
    for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
        vec2 o=vec2(i,j);
        visibility+=step(q.z-.00023,texture(sunDepth,q.xy+o/3072.).r);
    }
    return visibility/25.;
}
vec3 indirect(vec3 N){
    vec3 grid=(p+N*.11+vec3(12.,.5,4.5))/vec3(24.,5.,9.);
    if(any(greaterThan(abs(grid-.5),vec3(.5)))) return vec3(0.);
    float slice=clamp(grid.y*32.-.5,0.,30.999);
    vec2 st=vec2(grid.x,(clamp(grid.z,.011,.989)+floor(slice))/32.);
    vec4 b=mix(texture(bounce,st),texture(bounce,st+vec2(0.,1./32.)),fract(slice));
    return gi*b.rgb*clamp(.34-.59*N.y*b.a,0.,1.);
}
vec3 mapped(vec3 N){
    vec2 a=dFdx(uv),b=dFdy(uv);
    vec3 x=cross(dFdy(p),N),y=cross(N,dFdx(p));
    vec3 T=x*a.x+y*b.x,B=x*a.y+y*b.y;
    vec2 slope=(texture(bumps,uv).rg*2.-1.)*sign(dot(cross(dFdx(p),dFdy(p)),N));
    float strength=inversesqrt(max(1e-16,max(dot(T,T),dot(B,B))));
    return normalize(N*sqrt(max(.08,1.-dot(slope,slope)))+(T*slope.x+B*slope.y)*strength);
}
void main(){
    vec3 N=normalize(n),V=normalize(eye-p);
    vec3 base=tint;
    if(material==7){
        vec4 leaf=texture(paint,uv);
        if(leaf.a<.43) discard;
        base*=leaf.rgb/leaf.a;
    }
    if(material==9){
        vec3 w=pow(abs(N),vec3(4.));
        w/=dot(w,vec3(1.));
        vec3 q=p*.25;
        vec3 stone=w.x*texture(paint,q.yz).rgb+w.y*texture(paint,q.xz).rgb+w.z*texture(paint,q.xy).rgb;
        base*=stone*4.5;
    }
    if(material<7){
        base*=texture(paint,uv).rgb;
        N=mapped(N);
    }
    float metal=float(abs(coat.y-5.)<.4);
    float skin=float(abs(coat.y-4.)<.4);
    float rough=clamp(.94-coat.z*.74,.22,.94);
    // Keep fine patina attached to the sculpt and fade it before it aliases.
    if(material<6){
        vec2 mm=uv*2400.;
        float visible=1.-smoothstep(.65,2.3,length(fwidth(mm)));
        float grain=speckle(vec3(floor(mm),coat.y))-.5;
        rough+=visible*grain*(.09+metal*.19);
        base*=1.+visible*grain*(.08+.18*metal);
    }
    vec3 H=normalize(V+L);
    float nv=max(dot(N,V),.001),nl=max(dot(N,L),0.);
    float nh=max(dot(N,H),0.);
    float a2=pow(rough,4.);
    float d=nh*nh*(a2-1.)+1.;
    float D=a2/(3.14159*d*d);
    float k=(rough+1.)*(rough+1.)*.125;
    vec3 f0=mix(vec3(.037),base,metal*.87);
    vec3 F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);
    vec3 spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
    float ao=clamp(coat.x,.04,1.);
    vec3 diffuse=base*(1.-.84*metal);
    float sun=visibility(normalize(n));
    vec3 direct=vec3(5.8,4.34,2.88)*sun;
    vec3 wrap=mix(vec3(nl),max(vec3(0.),(dot(N,L)+vec3(.35,.17,.11))/vec3(1.35,1.17,1.11)),skin);
    vec3 color=direct*(diffuse*wrap/3.14159+spec*nl)*mix(.45,1.,ao);
    vec3 ambient=vec3(.29,.40,.56)*(.64+.36*N.y)+skin*vec3(.105,.075,.058);
    color+=diffuse*(ambient+indirect(N))*ao;
    vec3 R=reflect(-V,N);
    vec3 env=mix(vec3(.14,.108,.08),vec3(.6,.83,1.18),smoothstep(-.22,.38,R.y));
    if(metal>.5) env=reflection(R,env);
    float cloth=float(abs(coat.y-3.)<.4);
    color+=cloth*pow(1.-nv,4.)*sqrt(base)*(.12+.32*sun);
    color+=env*(f0+(1.-f0)*pow(1.-nv,5.))*(1.-rough*.73)*ao;
    float distanceToEye=length(p-eye);
    float mist=1.-exp(-max(0.,distanceToEye-5.)*.014);
    vec3 air=mix(vec3(.43,.59,.77),vec3(1.44,1.16,.85),pow(max(0.,dot(-V,L)),4.));
    frag=vec4(mix(color,air,mist),1.);
}
