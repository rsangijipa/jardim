(function () {
  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) {
      return false;
    }
  }

  function fatal(msg) {
    var div = document.createElement('div');
    div.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#111;color:#f4efe4;font-family:sans-serif;padding:24px;text-align:center;z-index:99999;';
    div.textContent = msg || 'Erro ao iniciar cena 3D.';
    document.body.appendChild(div);
  }

  function macroVariation(mat, _name, opts) {
    if (!mat || !mat.onBeforeCompile) return mat;
    var scale = (opts && opts.scale) || 1.0;
    var tone = (opts && opts.tone) || 0.14;
    var prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prevCompile) prevCompile.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vS3DWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvS3DWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vS3DWorldPos;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' +
          'float s3dMacro = sin(vS3DWorldPos.x * ' + scale.toFixed(2) + ') * cos(vS3DWorldPos.z * ' + scale.toFixed(2) + ');\n' +
          'diffuseColor.rgb *= (1.0 + s3dMacro * ' + tone.toFixed(3) + ');'
        );
    };
    return mat;
  }

  function create(_opts) {
    return {
      goal: function () {},
      frame: function () {},
      setQuality: function () {},
      dispose: function () {},
    };
  }

  window.S3DKit = {
    webglAvailable: webglAvailable,
    fatal: fatal,
    macroVariation: macroVariation,
    create: create,
  };
})();
