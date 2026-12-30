#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 p,n,tint,coat;
in vec3 rest;
in vec2 uv;
uniform vec3 eye;
uniform mat4 light,movingLight;
uniform sampler2D paint,bumps,sunDepth,bounce,flux,face;
uniform highp sampler2DShadow movingDepth;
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

// Bind-space fields stay attached when the head turns. Values in this section
// are in metres in the sculpt, including the pore spacing and scratch widths.
float mottling(vec3 q){
    vec3 a=floor(q),b=fract(q);
    b=b*b*(3.-2.*b);
    vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
    return mix(mix(mix(speckle(a),speckle(a+x),b.x),mix(speckle(a+y),speckle(a+x+y),b.x),b.y),
               mix(mix(speckle(a+z),speckle(a+x+z),b.x),mix(speckle(a+y+z),speckle(a+1.),b.x),b.y),b.z);
}
// Recover the surface gradient in world space from a height in metres.
vec3 relief(vec3 N,float h){
    vec3 x=dFdx(p),y=dFdy(p);
    vec3 a=cross(y,N),b=cross(N,x);
    float det=dot(a,x);
    vec3 slope=(a*dFdx(h)+b*dFdy(h))*sign(det)/max(abs(det),1e-12);
    return normalize(N-slope/max(1.,length(slope)*3.));
}
float ridge(float x,float width){return exp(-x*x/(width*width));}

void complexion(vec3 q,float footprint,inout vec3 base,inout vec3 N,inout float rough){
    float cheek=abs(q.z);
    float faceMask=smoothstep(.02,.07,q.x)*smoothstep(-.14,-.05,q.y);
    float oil=ridge(q.z,.019)*faceMask;
    float flushNoise=mottling(rest*93.)-.5;
    float fleck=mottling(rest*334.)-.5;
    float fine=1.-smoothstep(.00037,.00145,footprint);
    float pores=mottling(rest*1080.+flushNoise*.8);
    float pits=smoothstep(.58,.91,pores)*fine;
    // The small wrinkles fan out from the outer eye. Interrupt them with
    // skin grain and ease the ends into the forehead and temples.
    float line=0.;
    float atEye=cheek-.047;
    float y=q.y+.00095*fleck+.00145*flushNoise;
    for(int j=-1;j<=1;j++){
        float s=float(j);
        line+=ridge(y-.004+s*.0025+atEye*(.17+.35*s),.00068)
              *ridge(atEye-.009,.01)*smoothstep(0.,.005,atEye);
        line+=ridge(y-.038-s*.006+4.4*q.z*q.z,.00073)*ridge(cheek,.037);
    }
    line+=.72*ridge(y+.009-8.*(cheek-.032)*(cheek-.032),.0011)*ridge(cheek-.032,.016);
    line+=.76*ridge(cheek-.0045-.14*(y-.01)+.00065*flushNoise,.0011)*ridge(y-.019,.009);
    line*=faceMask*(.76+.5*flushNoise);
    float sunspot=smoothstep(.76,.9,mottling(rest*211.))*faceMask;
    base*=vec3(.88,.95,1.03)*(1.+flushNoise*vec3(.14,.23,.26)+fleck*.13);
    base*=1.-.23*line-.14*pits-.15*sunspot;
    // Tint the skin under the roots with the same arch as brow_density.
    float t=clamp((cheek-.009)/.05,0.,1.);
    float arch=.0145+.008*sin(t*2.65)+.005*t;
    float roots=ridge(q.y-arch+fleck*.0015,.0048-.0029*t*t);
    roots*=smoothstep(.007,.014,cheek)*(1.-smoothstep(.049,.060,cheek))*faceMask;
    base=mix(base,vec3(.014,.011,.01),.93*roots);
    rough=clamp(.63-.13*oil+.15*flushNoise+.1*fleck+.12*pits,.43,.81);
    N=relief(N,.000068*fleck-.000061*pits-.00015*line);
}
void forged(float footprint,inout vec3 base,inout vec3 N,inout float rough){
    float pits=mottling(rest*490.);
    float hammer=mottling(rest*97.);
    float stain=mottling(rest*26.+hammer*.24);
    vec3 grain=rest*vec3(52.,960.,73.);
    float scratch=smoothstep(.76,.92,mottling(grain+rest.x*140.))
                 *(1.-smoothstep(.0006,.0019,footprint));
    float brass=smoothstep(.025,.115,base.r-base.b);
    float oxide=brass*smoothstep(.53,.86,stain+.18*(hammer-.5))*(1.-.6*coat.x);
    base=mix(base*mix(vec3(.87,.92,1.),vec3(.92,1.,1.18),brass),vec3(.029,.064,.059),oxide);
    base*=.66+.43*hammer+.22*pits+.44*scratch;
    rough=clamp(rough+.23*(hammer-.5)+.18*(pits-.5)+.23*oxide-.18*scratch,.25,.8);
    N=relief(N,.00025*hammer+.00014*pits-.00009*scratch);
}
// The dense layer follows the same growth pattern as the geometric fibres.
// Work in head space to avoid texture seams across the scalp and beard.
float locks(vec3 q,float footprint){
    float sweep=atan(q.z,q.x+.05);
    float side=abs(q.z);
    float lip=smoothstep(.066,.092,q.x)*smoothstep(-.079,-.055,q.y);
    float lengthwise=mix(q.y,side,lip);
    float across=mix(side+.36*q.x+.09*q.y,q.y+.43*side,lip);
    if(q.y>.04){
        across=sweep*.064+.18*q.y;
        lengthwise=q.y;
    }else if(q.y>-.042){
        across=q.x+.28*side+.15*q.y;
    }
    float wave=mottling(vec3(across*170.,lengthwise*26.,1.));
    float hair=mottling(vec3(across*1100.+wave*1.7,lengthwise*38.,2.));
    return .58*(wave-.5)+1.42*(hair-.5)*(1.-smoothstep(.0003,.0019,footprint));
}
float movingShadow(vec3 N){
    vec3 q=(movingLight*vec4(p+N*.003,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(q-.5),vec3(.498)))) return 1.;
    float sum=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 uvShadow=q.xy+vec2(x,y)/vec2(textureSize(movingDepth,0));
        sum+=texture(movingDepth,vec3(uvShadow,q.z-.00021));
    }
    return sum/9.;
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
    vec3 q=(rest-vec3(.024,1.772,0.))/1.16;
    float footprint=max(length(dFdx(rest)),length(dFdy(rest)));
    bool iris=material==0 && skin>.5 && coat.z>.88;
    bool hair=material==10 || (material==0 && abs(coat.y-14.)<.4);
    if(material==0){
        if(skin>.5 && !iris) complexion(q,footprint,base,N,rough);
        if(metal>.5) forged(footprint,base,N,rough);
        if(abs(coat.y-11.)<.4 && coat.z<.1){
            float warp=sin(3050.*(rest.x+rest.z))*sin(3500.*rest.y);
            base*=1.+.17*warp*(1.-smoothstep(.0005,.0018,footprint))+.2*(mottling(rest*151.)-.5);
            rough=.83;
        }
    }
    if(iris && q.y>.0095){
        // Above the eye opening the upper lid shades the sclera.
        base=vec3(.071,.023,.015);
        iris=false;
        rough=.72;
    }
    if(iris) rough=.20;
    if(hair) rough=.79;
    float nv=max(dot(N,V),.001),nl=max(dot(N,L),0.);
    float nh=max(dot(N,H),0.);
    float a2=pow(rough,4.);
    float d=nh*nh*(a2-1.)+1.;
    float D=a2/(3.14159*d*d);
    float k=(rough+1.)*(rough+1.)*.125;
    vec3 f0=mix(vec3(material==0 && skin>.5 ? .023 : .037),base,metal*.87);
    vec3 F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);
    vec3 spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
    float ao=clamp(coat.x,.04,1.);
    vec3 diffuse=base*(1.-.84*metal);
    float sun=min(visibility(normalize(n)),movingShadow(normalize(n)));
    vec3 direct=vec3(5.8,4.34,2.88)*sun;
    vec3 wrap=mix(vec3(nl),max(vec3(0.),(dot(N,L)+vec3(.35,.17,.11))/vec3(1.35,1.17,1.11)),skin);
    vec3 color=direct*(diffuse*wrap/3.14159+spec*nl)*mix(.45,1.,ao);
    vec3 ambient=vec3(.29,.40,.56)*(.64+.36*N.y)+skin*vec3(.105,.075,.058);
    color+=diffuse*(ambient+indirect(N))*ao;
    vec3 R=reflect(-V,N);
    vec3 env=mix(vec3(.14,.108,.08),vec3(.6,.83,1.18),smoothstep(-.22,.38,R.y));
    if(metal>.5) env=mix(env,reflection(R,env),material==0?.4:1.);
    float cloth=float(abs(coat.y-3.)<.4);
    color+=cloth*pow(1.-nv,4.)*sqrt(base)*(.12+.32*sun);
    // At a tight lid fold the perturbed normal can turn away from the
    // camera. Limit the grazing sky contribution to exposed skin.
    float skyWeight=material==0 && skin>.5 && !iris ? smoothstep(.025,.36,nv)*ao : 1.;
    color+=env*skyWeight*(f0+(1.-f0)*pow(1.-nv,5.))*(1.-rough*.73)*ao;
    if(hair){
        // A strand reflects in a cone around its axis. Use the lengthwise
        // derivative of the ribbon, preserving the glint as the viewer turns.
        vec3 T=vec3(.22,1.,-.3);
        if(material==10){
            vec3 axis=dFdy(uv.x)*dFdx(p)-dFdx(uv.x)*dFdy(p);
            T=axis/max(length(axis),1e-12);
        } else {
            T=normalize(T-N*dot(T,N));
        }
        float glint=ridge(abs(dot(T,H))-.085,.16);
        float rim=pow(1.-nv,3.);
        float variation=material==0 ? locks(q,footprint) : 0.;
        float fibre=material==10?1.:.4;
        color=base*(ambient+direct*(.06+.18*nl)+indirect(N))*ao;
        color+=fibre*(glint*direct*.012*(.18+nl)+vec3(.023,.029,.039)*rim)*ao;
        color*=max(.12,1.+variation*1.6);
        color+=vec3(.035,.039,.053)*ao*max(0.,N.y)*(.5+variation)*(.46+rim);
    }
    if(iris){
        // Small corneal reflections of sky and sun above the shaded iris.
        color+=vec3(.07,.085,.11)*smoothstep(.3,.67,R.y)*ao;
        color+=vec3(.56,.55,.52)*pow(max(0.,dot(R,normalize(vec3(-.51,.42,.73)))),260.);
    }
    float distanceToEye=length(p-eye);
    float mist=1.-exp(-max(0.,distanceToEye-5.)*.014);
    vec3 air=mix(vec3(.43,.59,.77),vec3(1.44,1.16,.85),pow(max(0.,dot(-V,L)),4.));
    float coverage=material==10?.84*(1.-uv.x*uv.x)*(1.-.6*uv.y):1.;
    frag=vec4(mix(color,air,mist),coverage);
}
