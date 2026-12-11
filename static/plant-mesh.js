const TAU = Math.PI * 2;
const add = (a, b) => a.map((value, index) => value + b[index]);
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const scale = (a, factor) => a.map(value => value * factor);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => scale(a, 1 / (Math.hypot(...a) || 1));
const mix = (a, b, amount) => add(scale(a, 1 - amount), scale(b, amount));

function stemAt(t) {
  return [.15 * Math.sin(t * 5.3) + .19 * t ** 2, t * 2.65, -.12 * Math.sin(t * 4.5) + .06 * t];
}

function curved(a, b, c, t) {
  return mix(mix(a, b, t), mix(b, c, t), t);
}

function tube(curve, radius, color, surface, kind = 0) {
  surface(23, 12, (u, v) => {
    const position = curve(u);
    const tangent = unit(subtract(curve(u + .005), curve(u - .005)));
    const side = unit(cross(tangent, [0, 0, 1]));
    const front = cross(side, tangent);
    const offset = add(scale(side, Math.cos(v * TAU)), scale(front, Math.sin(v * TAU)));
    return add(position, scale(offset, radius(u)));
  }, () => color, kind);
}

function createGeometry() {
  const vertices = [];
  const indices = [];

  function surface(rows, columns, position, color, kind) {
    const start = vertices.length / 12;
    for (let row = 0; row <= rows; row += 1) {
      const u = row / rows;
      for (let column = 0; column <= columns; column += 1) {
        const v = column / columns;
        const du = subtract(position(u + .002, v), position(u - .002, v));
        const dv = subtract(position(u, v + .002), position(u, v - .002));
        vertices.push(...position(u, v), ...unit(cross(du, dv)), ...color(u, v), u, v, kind);
        if (row === rows || column === columns) continue;
        const point = start + row * (columns + 1) + column;
        const next = point + columns + 1;
        indices.push(point, next, point + 1, point + 1, next, next + 1);
      }
    }
  }

  tube(stemAt, u => .057 * (1 - u) ** 1.35 + .014, [.24, .40, .106], surface);

  const leaves = [
    // Attachment height, direction around the stem, length, width, lift, tint.
    [.17, 3.12, .76, .29, .43, [.27, .49, .13]],
    [.24, -.53, .82, .31, .36, [.31, .55, .15]],
    [.33, 2.69, 1.18, .48, .30, [.37, .60, .17]],
    [.39, .17, 1.16, .44, .26, [.28, .55, .15]],
    [.49, 4.63, 1.03, .40, .46, [.32, .59, .16]],
    [.55, 1.52, .87, .33, .42, [.36, .62, .19]],
    [.62, 3.46, 1.02, .45, .51, [.42, .65, .16]],
    [.68, .61, 1.05, .39, .56, [.46, .66, .16]],
    [.77, 2.29, .82, .32, .59, [.42, .66, .19]],
    [.84, 5.37, .76, .30, .72, [.51, .69, .21]],
    [.91, 3.28, .55, .22, .88, [.56, .73, .22]],
    [.97, .31, .57, .18, .94, [.59, .76, .25]],
  ];
  for (const [height, angle, length, width, lift, tint] of leaves) {
    const stem = stemAt(height);
    const direction = [Math.cos(angle), 0, Math.sin(angle)];
    const side = [-direction[2], 0, direction[0]];
    const center = add(add(stem, scale(direction, .24)), [0, .14, 0]);
    const joint = add(add(stem, scale(direction, .17)), [0, .05, 0]);
    tube(t => curved(stem, joint, center, t), t => .033 - t * .017, [.34, .52, .13], surface);
    surface(40, 24, (t, v) => {
      const s = v * 2 - 1;
      const envelope = Math.pow(Math.max(.0001, Math.sin(t * Math.PI)), .87) * (1.26 - .49 * t);
      const edge = Math.abs(s) ** 3;
      const serration = 1 - edge * (.028 * Math.cos(t * TAU * 10) + .021 * Math.cos(t * TAU * 4));
      const lateral = s * width * envelope * serration * (1 + .11 * s * Math.sin(height * 23)) + .095 * Math.sin(t * Math.PI);
      const bend = lift * Math.sin(t * 1.78) * .77 - .17 * t ** 3;
      const ribShape = .028 * Math.sin(24 * t - Math.abs(s) * 4.7) * Math.abs(s) * (1 - .5 * edge);
      const crossCurve = envelope * (-.125 * s ** 2 + (.25 + .15 * Math.sin(angle)) * s + ribShape + .024 * edge * Math.sin(19 * t + s * 2));
      return add(add(add(center, scale(direction, t * length)), scale(side, lateral)), [0, bend + crossCurve, 0]);
    }, (t, v) => scale(tint, .83 + .13 * t + .12 * Math.sin(v * Math.PI)), 1);
  }

  surface(35, 44, (u, v) => {
    const a = v * TAU;
    const edge = Math.sin(Math.PI * u) ** 2;
    const lump = .81 + .13 * Math.cos(a * 4 + u * 6) + .06 * Math.sin(a * 9 - u * 16) + .04 * Math.cos(a * 17 + u * 21);
    const radius = edge ** .41 * .51 * lump;
    const relief = edge * (.048 * Math.cos(a * 6) + .023 * Math.sin(a * 13 + 15 * u));
    return [Math.cos(a) * radius, .17 - .77 * u + relief, Math.sin(a) * radius * .88];
  }, (u, v) => mix([.29, .29, .115], [.30, .19, .108], Math.min(1, u * 1.5 + .08 * Math.sin(v * 28))), 2);

  for (let index = 0; index < 14; index += 1) {
    const angle = index * 2.4;
    const radial = distance => [Math.cos(angle) * distance, 0, Math.sin(angle) * distance];
    const a = add(radial(.055), [0, -.19, 0]);
    const b = add(radial(.42), [0, -.39, 0]);
    const c = add(radial(.12 + index % 4 * .051), [0, -.94 - .10 * Math.sin(index), 0]);
    const root = t => add(curved(a, b, c, t), [.024 * Math.sin(t * 12 + index) * t, 0, -.05 * t]);
    tube(root, t => .023 * (1 - t) + .002, [.49, .31, .174], surface, 3);
    const fork = root(.60 + .12 * Math.sin(index * 2));
    const tip = add(fork, [.13 * Math.cos(angle + 1.1), -.24, .14 * Math.sin(angle + 1.1)]);
    tube(t => curved(fork, add(fork, [0, -.08, .015]), tip, t), t => .009 * (1 - t) + .001, [.56, .38, .22], surface, 3);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const vertexSource = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec3 aSurface;
uniform vec2 uAngle;
uniform float uBreeze;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vSurface;
varying vec3 vPosition;
vec3 rotate(vec3 vector) {
  float c = cos(uAngle.x), s = sin(uAngle.x), p = cos(uAngle.y), q = sin(uAngle.y);
  vec3 turned = vec3(c * vector.x + s * vector.z, vector.y, -s * vector.x + c * vector.z);
  return vec3(turned.x, p * turned.y - q * turned.z, q * turned.y + p * turned.z);
}
void main() {
  float height = smoothstep(.08, 3.1, aPosition.y);
  float tip = aSurface.z > .5 && aSurface.z < 1.5 ? aSurface.x * aSurface.x : 0.;
  vec3 sway = uBreeze * vec3(.050 * height * height, .028 * tip * height, .035 * tip);
  vec3 position = rotate(aPosition + sway - vec3(0., 1.25, 0.));
  float perspective = 1. + position.z * .068;
  gl_Position = vec4(position.xy * .422 * perspective, -.36 * position.z, 1.);
  vNormal = rotate(aNormal);
  vColor = aColor;
  vSurface = aSurface;
  vPosition = aPosition;
}`;

const fragmentSource = `
precision highp float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vSurface;
varying vec3 vPosition;
float grain(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 23.905))) * 15758.21);
}
float ridge(float phase, float width) {
  return 1. - smoothstep(width, width * 2.7, abs(fract(phase + .5) - .5));
}
void main() {
  vec3 normal = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 key = normalize(vec3(-.57,.76,.49));
  vec3 fill = normalize(vec3(.68,.21,.69));
  float diffuse = max(0., dot(normal, key));
  float bounce = max(0., dot(normal, fill));
  float transmission = max(0., dot(-normal, key));
  float fresnel = pow(1. - abs(normal.z), 3.4);
  float shine = pow(max(0., dot(normal, normalize(key + vec3(0.,0.,1.)))), 27.);
  vec3 color = vColor;
  if (vSurface.z > 2.5) {
    color *= .81 + grain(floor(vPosition * 110.)) * .27;
  } else if (vSurface.z > 1.5) {
    float coarse = grain(floor(vPosition * 48.));
    float fine = grain(floor(vPosition * 162.));
    color *= .53 + coarse * .36 + fine * .53 + .08 * sin(vPosition.x * 28. + vPosition.y * 35.);
  } else if (vSurface.z > .5) {
    float t = vSurface.x;
    float lateral = abs(vSurface.y - .5) * 2.;
    float tipFade = 1. - .65 * smoothstep(.70, 1., t);
    float midrib = (1. - smoothstep(.008, .049, lateral)) * (1. - .67 * t);
    float forkPhase = t * 12.5 - lateral * (2.20 + .37 * t) + lateral * lateral * .57;
    float branching = ridge(forkPhase, .081) * smoothstep(0., .14, t) * (1. - .79 * lateral) * tipFade;
    float network = ridge(forkPhase * 2. - lateral * 9., .095) * lateral * (1. - lateral) * tipFade;
    float tissue = grain(floor(vec3(t * 240., lateral * 128., vPosition.y * 20.)));
    color = mix(color, vec3(.69,.77,.32), .47 * midrib + .19 * branching + .14 * network);
    color *= .82 + .19 * tissue + .10 * sin(t * 21. + lateral * 4.) + .08 * lateral;
    color += vec3(.20,.24,.058) * transmission * (.35 + .60 * lateral);
    shine *= (.52 + .48 * tissue) * (1. - .35 * branching);
  }
  vec3 lighting = vec3(.44,.49,.39) + diffuse * vec3(.62,.61,.48) + bounce * vec3(.12,.18,.14);
  vec3 lit = color * lighting + vec3(.51,.51,.24) * (shine * .20 + fresnel * .12);
  gl_FragColor = vec4(lit, 1.);
}`;

export function createPlantRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) return null;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const { vertices, indices } = createGeometry();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  ['aPosition', 'aNormal', 'aColor', 'aSurface'].forEach((attribute, index) => {
    const location = gl.getAttribLocation(program, attribute);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 48, index * 12);
  });
  const angle = gl.getUniformLocation(program, 'uAngle');
  const breeze = gl.getUniformLocation(program, 'uBreeze');
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  return (yaw, pitch, sway) => {
    if (gl.isContextLost()) return;
    const size = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.8)));
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(angle, yaw, pitch);
    gl.uniform1f(breeze, sway);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };
}
