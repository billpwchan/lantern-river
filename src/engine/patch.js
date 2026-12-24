// patch(material, …) puts the shared light and air into a standard three.js material.
import { U } from './uniforms.js';
import { GI_GLSL, GI_VERT, GI_FRAG_CARRIED, VERT_HEAD, LIGHTS_BEGIN, FRAG_HEAD, NEAR_FADE, WP_VERT } from './glsl.js';

/**
 * Patch a built-in material (Standard or Lambert) with the shared world: fog/mist, lamps, lightning, snow, wetness.
 * opts: { snow: 0..1 how much snow can settle, wet: 0..1 porous darkening, hooks: {vertexPre, vertexPost, fragMap, fragLight} }
 */
export function patch(mat, opts = {}) {
  const snow = opts.snow ?? 1;
  const wet = opts.wet ?? 1;
  const hooks = opts.hooks || {};
  const extraUniforms = opts.uniforms || {};
  // the ground never fades: the eye can come close to it only looking down at it
  const nearFade = opts.nearFade ?? opts.key !== 'terrain';
  // the ground's material fills all sixteen texture units: it reads the bounced light a vertex at a time
  const carried = opts.key === 'terrain';
  // the canal's own stone draws its caustics itself, sharper, at the waterline
  const caustics = !/^(canal-stone|terrain|grass|foliage|bark|hillwood|lotus|fest|farm)/.test(opts.key || '');
  // the lamps' own shadows, on what is built and on people; leaves and grass are too small and too many to look them up
  const shade = opts.shade ?? !/^(terrain|grass|foliage|bark|hillwood|lotus|farm)/.test(opts.key || '');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, extraUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}\n${carried ? GI_VERT : ''}\n${opts.vertexHead || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${hooks.beginNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${hooks.vertex || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WP_VERT}\n${carried ? 'lrGiRead(vLrWP, normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz)); vGiS = lrGiSky; vGiB = lrGiBounce; vGiV = lrGiV;' : ''}\n${hooks.vertexPost || ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${carried ? FRAG_HEAD.replace(GI_GLSL, GI_FRAG_CARRIED) : FRAG_HEAD.replace('/*SHADE*/', shade ? '#define LAMP_SHADE' + (/^people|^life/.test(opts.key || '') ? '\n#define NO_WALKERS' : '') + (opts.roof ? '\n#define LAMP_ROOF' : '') : '')}\n${opts.fragHead || ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${nearFade ? NEAR_FADE : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${hooks.map || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${hooks.normal || ''}`)
      .replace('#include <alphatest_fragment>', `${hooks.alpha || ''}\n#include <alphatest_fragment>`)
      .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN)
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        vec3 lrNW = inverseTransformDirection(normal, viewMatrix);
        ${hooks.preLight || ''}
        {
          // settled snow on upward faces, broken up by noise; wet surfaces darken and gloss
          float lrSnowK = ${snow.toFixed(3)} * uSnow;
          if (lrSnowK > 0.001) {
            float sn = lrNoise(vLrWP.xz * 0.9) * 0.5 + lrNoise(vLrWP.xz * 0.13) * 0.5;
            float cover = smoothstep(0.55 - 0.35 * lrSnowK, 0.85 - 0.25 * lrSnowK, lrNW.y + (sn - 0.5) * 0.5) * smoothstep(0.0, 0.35, lrSnowK + sn * 0.3 - 0.15);
            cover *= smoothstep(-0.05, 0.25, vLrWP.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96), cover);
            #ifdef STANDARD
              roughnessFactor = mix(roughnessFactor, 0.55, cover);
            #endif
          }
          float lrWetK = ${wet.toFixed(3)} * uWet;
          diffuseColor.rgb *= 1.0 - 0.38 * lrWetK;
          #ifdef STANDARD
            roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, lrWetK);
          #endif
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #ifdef STANDARD
        {
          // no environment map: the sky reaches glossy surfaces (tiles, wet stone, leaves at grazing angles) here
          vec3 lrR = reflect(-geometryViewDir, geometryNormal);
          float lrHor = min(1.0 + dot(lrR, geometryNormal), 1.0);
          // of the sky, only what can be seen from here: under a roof or in a lane the rest is what the walls send back
          vec3 lrRW = inverseTransformDirection(lrR, viewMatrix);
          float lrOp = mix(lrGiOpen(lrRW), clamp(lrGiV.w + dot(lrGiV.xyz, lrRW), 0.0, 1.0), material.roughness * material.roughness * 0.5);
          radiance += (lrSkyRadiance(lrRW, material.roughness) * lrOp + lrGiBounce * (1.0 - lrOp)) * lrHor * lrHor * uSkySpec;
        }
        #endif
        #include <lights_fragment_end>
        #ifdef STANDARD
          // the sun's or the moon's own image in a wet stone is a hundred times its light, and from afar all of it falls
          // on one pixel (past what the frame can hold, even): the glow then made a ball of light of it, as wide as a
          // house. Four times is already far over white
          reflectedLight.directSpecular = min(reflectedLight.directSpecular * lrSheen, uSunCol * 4.0);
          lrLampRough = material.roughness;
        #endif
        vec3 lrLampD = lrLamps(vLrWP, lrNW, ${(opts.wrap ?? 0).toFixed(2)});
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * (lrLampD + uFlash * vec3(1.1, 1.2, 1.5) * max(dot(lrNW, uFlashDir) * 0.6 + 0.4, 0.0) + uFwCol * max(dot(lrNW, uFwDir) * 0.7 + 0.3, 0.0));
        #ifdef STANDARD
          reflectedLight.directSpecular += lrLampS;
        #endif
        ${caustics ? `if (lrGiGlint > 0.01 && uSunDir.y > 0.03 && uNight < 0.95) {
          // the sun off the canal, up on to eaves, ceilings, hulls and the shaded fronts across from it
          float gF = max(dot(lrNW, vec3(uSunDir.x, -uSunDir.y, uSunDir.z)) * 0.85 + 0.15, 0.0) * lrGiGlint * (1.0 - 0.8 * uRain) * (1.0 - uNight);
          if (gF > 0.0) {
            vec2 gW = vLrWP.xz + uSunDir.xz * (max(vLrWP.y, 0.0) / uSunDir.y);
            float gFr = 0.045 + 0.95 * pow(1.0 - uSunDir.y, 5.0);
            reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * uSunCol * (gF * gFr * lrCaustic(gW * 1.6, length(vLrWP.y / max(uSunDir.y, 0.1))));
          }
        }` : ''}
        if (uSelR.w > 0.001) {
          // the selected building: lifted a little and rimmed in gold, breathing slowly; as bright by night as by day
          vec2 sd = vLrWP.xz - uSel.xy;
          vec2 sq = abs(vec2(sd.x * uSelR.x - sd.y * uSelR.y, sd.x * uSelR.y + sd.y * uSelR.x)) - uSel.zw;
          float sIn = smoothstep(0.4, -0.05, max(sq.x, sq.y)) * smoothstep(uSelR.z + 0.8, uSelR.z - 0.1, vLrWP.y) * uSelR.w;
          if (sIn > 0.0) {
            float sFr = pow(1.0 - abs(dot(normalize(cameraPosition - vLrWP), lrNW)), 3.0);
            float sA = 2.0 * dot(uAmbUp, vec3(0.2126, 0.7152, 0.0722)), sB = 0.8 + 0.2 * sin(uTime * 2.4), sK = (0.3 + sA) * sB;
            vec3 sGold = vec3(1.0, 0.7, 0.3);
            // a flat lift as well as the rim: seen from above a roof faces the eye and has almost no rim, and the
            // hover over it must still read at builder height by night. Pale, as if lamplit: a gold wash on grey
            // tiles read as brown dirt
            vec3 sPale = vec3(1.0, 0.93, 0.8);
            // (by night a third of it: over a dark roof the full lift was a coat of yellow paint)
            reflectedLight.indirectDiffuse += material.diffuseColor * sPale * 0.55 * (0.05 + sA) * sB * sIn;
            totalEmissiveRadiance += mix(sPale * 0.012, sGold * 0.9, sFr) * sK * sIn;
          }
        }
        ${hooks.light || ''}`
      )
      .replace('#include <fog_fragment>', /* glsl */ `
        #ifdef OPAQUE
          // lamps cast no shadows of their own: corners and the undersides of rails take most of the ambient's shading
          // from them too, or a lit corridor has no depth
          gl_FragColor.a = mix(gl_FragColor.a, clamp(dot(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular + BRDF_Lambert(material.diffuseColor) * lrLampD * 0.75, vec3(0.2126, 0.7152, 0.0722)) / max(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), 1e-5), 0.0, 1.0), uAoW);
        #endif
        // (the bed under the water too: a willow's thin leaves let it through, and bare of haze it showed black between them.
        // water.js takes this air off again before it looks through to the bed)
        gl_FragColor.rgb = lrAtmos(gl_FragColor.rgb, vLrWP);
        ${hooks.post || ''}`);
    if (opts.onShader) opts.onShader(sh);
  };
  mat.customProgramCacheKey = () => 'sf:' + (opts.key || mat.type) + ':' + snow + ':' + wet;
  return mat;
}
