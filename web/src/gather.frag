#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D sunDepth,flux,face;
uniform mat4 light,inverseLight;
out vec4 irradiance;
// One diffuse bounce from the sun's reflective shadow map. Stack 32 horizontal
// slices of 128 x 48 probes vertically. Alpha carries mean incoming elevation.
void main(){
    vec3 cell=vec3(gl_FragCoord.x,floor(gl_FragCoord.y/48.)+.5,mod(gl_FragCoord.y,48.));
    vec3 p=cell*vec3(.1875,.15625,.1875)-vec3(12.,.5,4.5);
    vec2 origin=(light*vec4(p,1.)).xy*.5+.5;
    vec3 sum=vec3(0.);
    float elevation=0.;
    const float radius=3.8;
    for(int i=0;i<192;i++){
        float t=(float(i)+.5)/192.;
        float angle=float(i)*2.399963;
        vec2 st=origin+vec2(cos(angle),sin(angle))*radius*t/28.;
        float z=texture(sunDepth,st).r;
        if(z>=1.) continue;
        vec3 q=(inverseLight*vec4(vec3(st,z)*2.-1.,1.)).xyz;
        vec3 d=p-q;
        vec3 axis=texture(face,st).xyz*2.-1.;
        float weight=max(0.,dot(axis,normalize(d)))/max(.048,dot(d,d));
        vec3 energy=texture(flux,st).rgb*(weight*t);
        sum+=energy;
        elevation+=normalize(d).y*energy.g;
    }
    irradiance=vec4(min(vec3(3.),sum*(2.*radius*radius/192.)),elevation/max(sum.g,.001));
}
