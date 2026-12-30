#version 300 es
precision highp float;
in vec2 uv;
in vec3 n,tint,coat;
uniform highp int material;
uniform sampler2D paint;
layout(location=0) out vec4 radiance;
layout(location=1) out vec4 orientation;
void main(){
    vec3 albedo=tint;
    if(material==7){vec4 leaf=texture(paint,uv);if(leaf.a<.43) discard;albedo*=leaf.rgb/leaf.a;}
    if(material<7) albedo*=texture(paint,uv).rgb;
    vec3 N=normalize(n);
    // Each texel covers equal area projected onto the plane facing the sun.
    radiance=vec4(albedo*coat.x*vec3(5.8,4.34,2.88)/3.14159,1.);
    orientation=vec4(N*.5+.5,1.);
}
