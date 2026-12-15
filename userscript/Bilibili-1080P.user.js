// ==UserScript==
// @name         Bilibili 1080P · 有声 MP4
// @namespace    local.bvs.dash1080
// @version      1.0.0
// @description  下载当前分P的普通1080P和音轨，合并保存到磁盘
// @match        https://www.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      bilivideo.com
// @connect      bilivideo.cn
// @connect      akamaized.net
// @connect      bilibili.com
// @run-at       document-idle
// @noframes
// ==/UserScript==
// Includes Mediabunny 1.66.7 (MPL-2.0), source: https://www.npmjs.com/package/mediabunny/v/1.66.7

(() => {
  // ../../../node_modules/mediabunny/dist/modules/src/misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  function assert(x) {
    if (!x) {
      throw new Error("Assertion failed.");
    }
  }
  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;
  var normalizeRotation = (rotation) => {
    const mappedRotation = (rotation % 360 + 360) % 360;
    if (mappedRotation === 0 || mappedRotation === 90 || mappedRotation === 180 || mappedRotation === 270) {
      return mappedRotation;
    } else {
      throw new Error(`Invalid rotation ${rotation}.`);
    }
  };
  var IDENTITY_MATRIX = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  var centeredTransformationMatrix = (linear, width, height) => {
    const [a, b, , c, d] = linear;
    const transformedWidth = Math.abs(a) * width + Math.abs(c) * height;
    const transformedHeight = Math.abs(b) * width + Math.abs(d) * height;
    return multiplyMatrices(multiplyMatrices(translationMatrix(-width / 2, -height / 2), linear), translationMatrix(transformedWidth / 2, transformedHeight / 2));
  };
  var extractRotationFromMatrix = (matrix) => {
    const [a, b] = matrix;
    const radians = Math.atan2(b, matrixIsFlipped(matrix) ? -a : a);
    return normalizeRotation(roundToMultiple(radians * RAD_TO_DEG, 90));
  };
  var matrixIsFlipped = (matrix) => {
    const [a, b, , c, d] = matrix;
    const det = a * d - b * c;
    return det < 0;
  };
  var rotationMatrix = (rotationInDegrees) => {
    const theta = rotationInDegrees * DEG_TO_RAD;
    const cosTheta = Math.round(Math.cos(theta));
    const sinTheta = Math.round(Math.sin(theta));
    return [
      cosTheta,
      sinTheta,
      0,
      -sinTheta,
      cosTheta,
      0,
      0,
      0,
      1
    ];
  };
  var translationMatrix = (x, y) => {
    return [
      1,
      0,
      0,
      0,
      1,
      0,
      x,
      y,
      1
    ];
  };
  var scaleMatrix = (x, y) => {
    return [
      x,
      0,
      0,
      0,
      y,
      0,
      0,
      0,
      1
    ];
  };
  var multiplyMatrices = (a, b) => {
    const result = new Array(9);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        result[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
      }
    }
    return result;
  };
  var last = (arr) => {
    return arr && arr[arr.length - 1];
  };
  var isU32 = (value) => {
    return value >= 0 && value < 2 ** 32;
  };
  var isI32 = (value) => {
    return value >= -(2 ** 31) && value < 2 ** 31;
  };
  var readExpGolomb = (bitstream) => {
    let leadingZeroBits = 0;
    while (bitstream.readBits(1) === 0 && leadingZeroBits < 32) {
      leadingZeroBits++;
    }
    if (leadingZeroBits >= 32) {
      throw new Error("Invalid exponential-Golomb code.");
    }
    const result = 2 ** leadingZeroBits - 1 + bitstream.readBits(leadingZeroBits);
    return result;
  };
  var readSignedExpGolomb = (bitstream) => {
    const codeNum = readExpGolomb(bitstream);
    return codeNum % 2 === 0 ? -(codeNum / 2) : (codeNum + 1) / 2;
  };
  var toUint8Array = (source2) => {
    if (source2.constructor === Uint8Array) {
      return source2;
    } else if (ArrayBuffer.isView(source2)) {
      return new Uint8Array(source2.buffer, source2.byteOffset, source2.byteLength);
    } else {
      return new Uint8Array(source2);
    }
  };
  var toDataView = (source2) => {
    if (source2.constructor === DataView) {
      return source2;
    } else if (ArrayBuffer.isView(source2)) {
      return new DataView(source2.buffer, source2.byteOffset, source2.byteLength);
    } else {
      return new DataView(source2);
    }
  };
  var TextEncoder = /* @__PURE__ */ (() => typeof globalThis.TextEncoder !== "undefined" ? globalThis.TextEncoder : class TextEncoder {
    constructor() {
      this.encoding = "utf-8";
    }
    encode(input = "") {
      const bytes2 = new Uint8Array(3 * input.length);
      let n = 0;
      for (let i = 0; i < input.length; i++) {
        let c = input.charCodeAt(i);
        if (c < 128) {
          bytes2[n++] = c;
        } else if (c < 2048) {
          bytes2[n++] = 192 | c >> 6;
          bytes2[n++] = 128 | c & 63;
        } else if (c < 55296 || c > 57343) {
          bytes2[n++] = 224 | c >> 12;
          bytes2[n++] = 128 | c >> 6 & 63;
          bytes2[n++] = 128 | c & 63;
        } else {
          const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
          if (c < 56320 && next >= 56320 && next <= 57343) {
            c = 65536 + (c - 55296 << 10) + (next - 56320);
            i++;
            bytes2[n++] = 240 | c >> 18;
            bytes2[n++] = 128 | c >> 12 & 63;
            bytes2[n++] = 128 | c >> 6 & 63;
            bytes2[n++] = 128 | c & 63;
          } else {
            bytes2[n++] = 239;
            bytes2[n++] = 191;
            bytes2[n++] = 189;
          }
        }
      }
      return bytes2.slice(0, n);
    }
  })();
  var TextDecoder = /* @__PURE__ */ (() => typeof globalThis.TextDecoder !== "undefined" ? globalThis.TextDecoder : class TextDecoder {
    constructor(label2 = "utf-8") {
      const normalized = label2.trim().toLowerCase();
      if (normalized === "utf-8" || normalized === "utf8" || normalized === "unicode-1-1-utf-8") {
        this.encoding = "utf-8";
      } else if (normalized === "utf-16le" || normalized === "utf-16") {
        this.encoding = "utf-16le";
      } else if (normalized === "utf-16be") {
        this.encoding = "utf-16be";
      } else {
        throw new RangeError(`The encoding label provided ('${label2}') is invalid.`);
      }
    }
    decode(input) {
      const bytes2 = input ? toUint8Array(input) : new Uint8Array(0);
      const units = [];
      if (this.encoding === "utf-8") {
        let i = bytes2.length >= 3 && bytes2[0] === 239 && bytes2[1] === 187 && bytes2[2] === 191 ? 3 : 0;
        while (i < bytes2.length) {
          const lead = bytes2[i];
          if (lead < 128) {
            units.push(lead);
            i++;
            continue;
          }
          let continuationCount;
          let codePoint;
          if (lead >= 194 && lead < 224) {
            continuationCount = 1;
            codePoint = lead & 31;
          } else if (lead >= 224 && lead < 240) {
            continuationCount = 2;
            codePoint = lead & 15;
          } else if (lead >= 240 && lead < 245) {
            continuationCount = 3;
            codePoint = lead & 7;
          } else {
            units.push(65533);
            i++;
            continue;
          }
          let lowerBound = lead === 224 ? 160 : lead === 240 ? 144 : 128;
          let upperBound = lead === 237 ? 159 : lead === 244 ? 143 : 191;
          let j = 1;
          for (; j <= continuationCount; j++) {
            const byte = i + j < bytes2.length ? bytes2[i + j] : 0;
            if (byte < lowerBound || byte > upperBound) {
              break;
            }
            codePoint = codePoint << 6 | byte & 63;
            lowerBound = 128;
            upperBound = 191;
          }
          i += j;
          if (j <= continuationCount) {
            units.push(65533);
          } else if (codePoint >= 65536) {
            codePoint -= 65536;
            units.push(55296 | codePoint >> 10, 56320 | codePoint & 1023);
          } else {
            units.push(codePoint);
          }
        }
      } else {
        const littleEndian = this.encoding === "utf-16le";
        const bomLow = littleEndian ? 255 : 254;
        const bomHigh = littleEndian ? 254 : 255;
        let i = bytes2.length >= 2 && bytes2[0] === bomLow && bytes2[1] === bomHigh ? 2 : 0;
        while (i + 1 < bytes2.length) {
          const unit = littleEndian ? bytes2[i] | bytes2[i + 1] << 8 : bytes2[i] << 8 | bytes2[i + 1];
          i += 2;
          if (unit >= 55296 && unit <= 56319) {
            const next = i + 1 < bytes2.length ? littleEndian ? bytes2[i] | bytes2[i + 1] << 8 : bytes2[i] << 8 | bytes2[i + 1] : -1;
            if (next >= 56320 && next <= 57343) {
              units.push(unit, next);
              i += 2;
            } else {
              units.push(65533);
              if (i + 1 === bytes2.length) {
                i++;
              }
            }
          } else if (unit >= 56320 && unit <= 57343) {
            units.push(65533);
          } else {
            units.push(unit);
          }
        }
        if (i < bytes2.length) {
          units.push(65533);
        }
      }
      let result = "";
      for (let i = 0; i < units.length; i += 8192) {
        result += String.fromCharCode(...units.slice(i, i + 8192));
      }
      return result;
    }
  })();
  var textDecoder = /* @__PURE__ */ new TextDecoder();
  var textEncoder = /* @__PURE__ */ new TextEncoder();
  var invertObject = (object) => {
    return Object.fromEntries(Object.entries(object).map(([key2, value]) => [value, key2]));
  };
  var COLOR_PRIMARIES_MAP = {
    bt709: 1,
    // ITU-R BT.709
    bt470bg: 5,
    // ITU-R BT.470BG
    smpte170m: 6,
    // ITU-R BT.601 525 - SMPTE 170M
    bt2020: 9,
    // ITU-R BT.202
    smpte432: 12
    // SMPTE EG 432-1
  };
  var COLOR_PRIMARIES_MAP_INVERSE = /* @__PURE__ */ invertObject(COLOR_PRIMARIES_MAP);
  var TRANSFER_CHARACTERISTICS_MAP = {
    "bt709": 1,
    // ITU-R BT.709
    "smpte170m": 6,
    // SMPTE 170M
    "linear": 8,
    // Linear transfer characteristics
    "iec61966-2-1": 13,
    // IEC 61966-2-1
    "pq": 16,
    // Rec. ITU-R BT.2100-2 perceptual quantization (PQ) system
    "hlg": 18
    // Rec. ITU-R BT.2100-2 hybrid loggamma (HLG) system
  };
  var TRANSFER_CHARACTERISTICS_MAP_INVERSE = /* @__PURE__ */ invertObject(TRANSFER_CHARACTERISTICS_MAP);
  var MATRIX_COEFFICIENTS_MAP = {
    "rgb": 0,
    // Identity
    "bt709": 1,
    // ITU-R BT.709
    "bt470bg": 5,
    // ITU-R BT.470BG
    "smpte170m": 6,
    // SMPTE 170M
    "bt2020-ncl": 9
    // ITU-R BT.2020-2 (non-constant luminance)
  };
  var MATRIX_COEFFICIENTS_MAP_INVERSE = /* @__PURE__ */ invertObject(MATRIX_COEFFICIENTS_MAP);
  var colorSpaceIsComplete = (colorSpace) => {
    return !!colorSpace && !!colorSpace.primaries && !!colorSpace.transfer && !!colorSpace.matrix && colorSpace.fullRange != null;
  };
  var colorSpaceIsEmpty = (colorSpace) => {
    return !colorSpace || colorSpace.primaries == null && colorSpace.transfer == null && colorSpace.matrix == null && colorSpace.fullRange == null;
  };
  var EMPTY_COLOR_SPACE = {
    primaries: void 0,
    transfer: void 0,
    matrix: void 0,
    fullRange: void 0
  };
  var isAllowSharedBufferSource = (x) => {
    return x instanceof ArrayBuffer || typeof SharedArrayBuffer !== "undefined" && x instanceof SharedArrayBuffer || ArrayBuffer.isView(x);
  };
  var AsyncMutex = class {
    constructor() {
      this.currentPromise = Promise.resolve();
      this.pending = 0;
    }
    async acquire() {
      let resolver;
      const nextPromise = new Promise((resolve) => {
        let resolved = false;
        resolver = () => {
          if (resolved) {
            return;
          }
          resolve();
          this.pending--;
          resolved = true;
        };
      });
      const currentPromiseAlias = this.currentPromise;
      this.currentPromise = nextPromise;
      this.pending++;
      await currentPromiseAlias;
      return resolver;
    }
  };
  var HEX_STRING_REGEX = /^[0-9a-fA-F]+$/;
  var bytesToHexString = (bytes2) => {
    return [...bytes2].map((x) => x.toString(16).padStart(2, "0")).join("");
  };
  var hexStringToBytes = (hexString) => {
    assert(hexString.length % 2 === 0);
    const bytes2 = new Uint8Array(hexString.length / 2);
    for (let i = 0; i < hexString.length; i += 2) {
      bytes2[i / 2] = parseInt(hexString.slice(i, i + 2), 16);
    }
    return bytes2;
  };
  var reverseBitsU32 = (x) => {
    x = x >> 1 & 1431655765 | (x & 1431655765) << 1;
    x = x >> 2 & 858993459 | (x & 858993459) << 2;
    x = x >> 4 & 252645135 | (x & 252645135) << 4;
    x = x >> 8 & 16711935 | (x & 16711935) << 8;
    x = x >> 16 & 65535 | (x & 65535) << 16;
    return x >>> 0;
  };
  var binarySearchExact = (arr, key2, valueGetter) => {
    let low = 0;
    let high = arr.length - 1;
    let ans = -1;
    while (low <= high) {
      const mid = low + high >> 1;
      const midVal = valueGetter(arr[mid]);
      if (midVal === key2) {
        ans = mid;
        high = mid - 1;
      } else if (midVal < key2) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return ans;
  };
  var binarySearchLessOrEqual = (arr, key2, valueGetter) => {
    let low = 0;
    let high = arr.length - 1;
    let ans = -1;
    while (low <= high) {
      const mid = low + (high - low + 1) / 2 | 0;
      const midVal = valueGetter(arr[mid]);
      if (midVal <= key2) {
        ans = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return ans;
  };
  var promiseWithResolvers = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
  var removeItem = (arr, item) => {
    const index = arr.indexOf(item);
    if (index !== -1) {
      arr.splice(index, 1);
    }
  };
  var findLastIndex = (arr, predicate) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (predicate(arr[i])) {
        return i;
      }
    }
    return -1;
  };
  var assertNever = (x) => {
    throw new Error(`Unexpected value: ${x}`);
  };
  var getUint24 = (view2, byteOffset, littleEndian) => {
    const byte1 = view2.getUint8(byteOffset);
    const byte2 = view2.getUint8(byteOffset + 1);
    const byte3 = view2.getUint8(byteOffset + 2);
    if (littleEndian) {
      return byte1 | byte2 << 8 | byte3 << 16;
    } else {
      return byte1 << 16 | byte2 << 8 | byte3;
    }
  };
  var setUint24 = (view2, byteOffset, value, littleEndian) => {
    value = value >>> 0;
    value = value & 16777215;
    if (littleEndian) {
      view2.setUint8(byteOffset, value & 255);
      view2.setUint8(byteOffset + 1, value >>> 8 & 255);
      view2.setUint8(byteOffset + 2, value >>> 16 & 255);
    } else {
      view2.setUint8(byteOffset, value >>> 16 & 255);
      view2.setUint8(byteOffset + 1, value >>> 8 & 255);
      view2.setUint8(byteOffset + 2, value & 255);
    }
  };
  var clamp = (value, min, max) => {
    return Math.max(min, Math.min(max, value));
  };
  var UNDETERMINED_LANGUAGE = "und";
  var roundIfAlmostInteger = (value) => {
    const rounded = Math.round(value);
    if (Math.abs(value / rounded - 1) < 10 * Number.EPSILON) {
      return rounded;
    } else {
      return value;
    }
  };
  var roundToMultiple = (value, multiple) => {
    return Math.round(value / multiple) * multiple;
  };
  var roundToDivisor = (value, multiple) => {
    return Math.round(value * multiple) / multiple;
  };
  var popcount = (value) => {
    let count = 0;
    while (value !== 0) {
      value &= value - 1;
      count++;
    }
    return count;
  };
  var ISO_639_2_REGEX = /^[a-z]{3}$/;
  var isIso639Dash2LanguageCode = (x) => {
    return ISO_639_2_REGEX.test(x);
  };
  var SECOND_TO_MICROSECOND_FACTOR = 1e6 * (1 + Number.EPSILON);
  var computeRationalApproximation = (x, maxDenominator) => {
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    let prevNumerator = 0, prevDenominator = 1;
    let currNumerator = 1, currDenominator = 0;
    let remainder = x;
    while (true) {
      const integer = Math.floor(remainder);
      const nextNumerator = integer * currNumerator + prevNumerator;
      const nextDenominator = integer * currDenominator + prevDenominator;
      if (nextDenominator > maxDenominator) {
        return {
          num: sign * currNumerator,
          den: currDenominator
        };
      }
      prevNumerator = currNumerator;
      prevDenominator = currDenominator;
      currNumerator = nextNumerator;
      currDenominator = nextDenominator;
      remainder = 1 / (remainder - integer);
      if (!isFinite(remainder)) {
        break;
      }
    }
    return {
      num: sign * currNumerator,
      den: currDenominator
    };
  };
  var isWebKitCache = null;
  var isWebKit = () => {
    if (isWebKitCache !== null) {
      return isWebKitCache;
    }
    return isWebKitCache = !!(typeof navigator !== "undefined" && // eslint-disable-next-line @typescript-eslint/no-deprecated
    (navigator.vendor?.match(/apple/i) || /AppleWebKit/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent) || /\b(iPad|iPhone|iPod)\b/.test(navigator.userAgent)));
  };
  var isChromiumCache = null;
  var isChromium = () => {
    if (isChromiumCache !== null) {
      return isChromiumCache;
    }
    return isChromiumCache = !!(typeof navigator !== "undefined" && (navigator.vendor?.includes("Google Inc") || /Chrome/.test(navigator.userAgent)));
  };
  var NativePromiseConstructor = /* @__PURE__ */ (() => (async () => {
  })().constructor)();
  var isThenable = (value) => {
    if (value instanceof NativePromiseConstructor || value instanceof Promise) {
      return true;
    }
    return typeof value?.then === "function";
  };
  var closedIntervalsOverlap = (startA, endA, startB, endB) => {
    return startA <= endB && startB <= endA;
  };
  var keyValueIterator = function* (object) {
    for (const key2 in object) {
      const value = object[key2];
      if (value === void 0) {
        continue;
      }
      yield { key: key2, value };
    }
  };
  var uint8ArraysAreEqual = (a, b) => {
    if (a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        return false;
      }
    }
    return true;
  };
  var polyfillSymbolDispose = () => {
    Symbol.dispose ??= /* @__PURE__ */ Symbol("Symbol.dispose");
  };
  var isNumber = (x) => {
    return typeof x === "number" && !Number.isNaN(x);
  };
  var arrayCount = (array, predicate) => {
    let count = 0;
    for (let i = 0; i < array.length; i++) {
      if (predicate(array[i])) {
        count++;
      }
    }
    return count;
  };
  var arrayArgmin = (array, getValue) => {
    let minIndex = -1;
    let minValue = Infinity;
    for (let i = 0; i < array.length; i++) {
      const value = getValue(array[i]);
      if (minIndex === -1 || value < minValue) {
        minValue = value;
        minIndex = i;
      }
    }
    return minIndex;
  };
  var simplifyRational = (rational) => {
    assert(Number.isInteger(rational.num));
    assert(Number.isInteger(rational.den));
    assert(rational.den !== 0);
    let a = Math.abs(rational.num);
    let b = Math.abs(rational.den);
    while (b !== 0) {
      const t = a % b;
      a = b;
      b = t;
    }
    const gcd = a || 1;
    return {
      num: rational.num / gcd,
      den: rational.den / gcd
    };
  };
  var toArray = (x) => {
    if (Array.isArray(x)) {
      return x;
    } else {
      return [x];
    }
  };
  var EventEmitter = class {
    constructor() {
      this._listeners = /* @__PURE__ */ new Map();
    }
    /** Registers a listener for the given event. Returns a function that, when called, removes the listener again. */
    on(event, listener, options) {
      if (!this._listeners.has(event)) {
        this._listeners.set(event, /* @__PURE__ */ new Set());
      }
      const entry = { fn: listener, once: options?.once ?? false };
      this._listeners.get(event).add(entry);
      return () => {
        this._listeners.get(event)?.delete(entry);
      };
    }
    /** @internal */
    _emit(...args) {
      const [event, data] = args;
      const listeners = this._listeners.get(event);
      if (!listeners) {
        return;
      }
      for (const entry of [...listeners]) {
        if (!listeners.has(entry)) {
          continue;
        }
        if (entry.once) {
          listeners.delete(entry);
        }
        try {
          entry.fn(data);
        } catch (error) {
          console.error(error);
        }
      }
    }
  };
  var isRecordStringString = (value) => {
    return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype && Object.values(value).every((x) => typeof x === "string");
  };
  var ISO_SUFFIX_REGEX = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?)?)?)?(?:Z|([+-])(\d{2})(?::?(\d{2}))?)?$/;
  var parseIsoSuffix = (text) => {
    const match = ISO_SUFFIX_REGEX.exec(text);
    if (!match) {
      return null;
    }
    const [, year, month = "01", day = "01", hours = "00", minutes = "00", seconds = "00", fraction = "", offsetSign = "+", offsetHours = "00", offsetMinutes = "00"] = match;
    const isoString = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
    const date = /* @__PURE__ */ new Date(`${isoString}.${fraction.padEnd(3, "0").slice(0, 3)}Z`);
    if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(isoString) || Number(offsetHours) > 23 || Number(offsetMinutes) > 59) {
      return null;
    }
    const offsetInMinutes = (offsetSign === "-" ? -1 : 1) * (60 * Number(offsetHours) + Number(offsetMinutes));
    date.setTime(date.getTime() - 6e4 * offsetInMinutes);
    return date;
  };

  // ../../../node_modules/mediabunny/dist/modules/src/logging.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var LogLevel;
  (function(LogLevel2) {
    LogLevel2[LogLevel2["Silent"] = 0] = "Silent";
    LogLevel2[LogLevel2["Errors"] = 1] = "Errors";
    LogLevel2[LogLevel2["Warnings"] = 2] = "Warnings";
    LogLevel2[LogLevel2["Info"] = 3] = "Info";
  })(LogLevel || (LogLevel = {}));
  var Logging = class _Logging {
    constructor() {
    }
    /** The current log level. Defaults to {@link LogLevel.Info}. */
    static get level() {
      return _Logging._level;
    }
    static set level(value) {
      if (value !== LogLevel.Silent && value !== LogLevel.Errors && value !== LogLevel.Warnings && value !== LogLevel.Info) {
        throw new TypeError("Invalid log level. Use one of the values of the LogLevel enum.");
      }
      _Logging._level = value;
    }
    /** @internal */
    static get _emitter() {
      return _Logging._emitterInstance ??= new EventEmitter();
    }
    /** Registers a listener for a log event. Returns a function that, when called, removes the listener again. */
    static on(event, listener, options) {
      return _Logging._emitter.on(event, listener, options);
    }
    /** @internal */
    static _error(...args) {
      _Logging._emitter._emit("error", args);
      if (_Logging._level >= LogLevel.Errors) {
        console.error(...args);
      }
    }
    /** @internal */
    static _warn(...args) {
      _Logging._emitter._emit("warn", args);
      if (_Logging._level >= LogLevel.Warnings) {
        console.warn(...args);
      }
    }
    /** @internal */
    static _info(...args) {
      _Logging._emitter._emit("info", args);
      if (_Logging._level >= LogLevel.Info) {
        console.info(...args);
      }
    }
  };
  Logging._level = LogLevel.Info;
  Logging._emitterInstance = null;

  // ../../../node_modules/mediabunny/dist/modules/src/metadata.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var RichImageData = class {
    /** Creates a new {@link RichImageData}. */
    constructor(data, mimeType) {
      this.data = data;
      this.mimeType = mimeType;
      if (!(data instanceof Uint8Array)) {
        throw new TypeError("data must be a Uint8Array.");
      }
      if (typeof mimeType !== "string") {
        throw new TypeError("mimeType must be a string.");
      }
    }
  };
  var AttachedFile = class {
    /** Creates a new {@link AttachedFile}. */
    constructor(data, mimeType, name, description) {
      this.data = data;
      this.mimeType = mimeType;
      this.name = name;
      this.description = description;
      if (!(data instanceof Uint8Array)) {
        throw new TypeError("data must be a Uint8Array.");
      }
      if (mimeType !== void 0 && typeof mimeType !== "string") {
        throw new TypeError("mimeType, when provided, must be a string.");
      }
      if (name !== void 0 && typeof name !== "string") {
        throw new TypeError("name, when provided, must be a string.");
      }
      if (description !== void 0 && typeof description !== "string") {
        throw new TypeError("description, when provided, must be a string.");
      }
    }
  };
  var validateMetadataTags = (tags) => {
    if (!tags || typeof tags !== "object") {
      throw new TypeError("tags must be an object.");
    }
    if (tags.title !== void 0 && typeof tags.title !== "string") {
      throw new TypeError("tags.title, when provided, must be a string.");
    }
    if (tags.description !== void 0 && typeof tags.description !== "string") {
      throw new TypeError("tags.description, when provided, must be a string.");
    }
    if (tags.artist !== void 0 && typeof tags.artist !== "string") {
      throw new TypeError("tags.artist, when provided, must be a string.");
    }
    if (tags.album !== void 0 && typeof tags.album !== "string") {
      throw new TypeError("tags.album, when provided, must be a string.");
    }
    if (tags.albumArtist !== void 0 && typeof tags.albumArtist !== "string") {
      throw new TypeError("tags.albumArtist, when provided, must be a string.");
    }
    if (tags.trackNumber !== void 0 && (!Number.isInteger(tags.trackNumber) || tags.trackNumber <= 0)) {
      throw new TypeError("tags.trackNumber, when provided, must be a positive integer.");
    }
    if (tags.tracksTotal !== void 0 && (!Number.isInteger(tags.tracksTotal) || tags.tracksTotal <= 0)) {
      throw new TypeError("tags.tracksTotal, when provided, must be a positive integer.");
    }
    if (tags.discNumber !== void 0 && (!Number.isInteger(tags.discNumber) || tags.discNumber <= 0)) {
      throw new TypeError("tags.discNumber, when provided, must be a positive integer.");
    }
    if (tags.discsTotal !== void 0 && (!Number.isInteger(tags.discsTotal) || tags.discsTotal <= 0)) {
      throw new TypeError("tags.discsTotal, when provided, must be a positive integer.");
    }
    if (tags.genre !== void 0 && typeof tags.genre !== "string") {
      throw new TypeError("tags.genre, when provided, must be a string.");
    }
    if (tags.date !== void 0 && (!(tags.date instanceof Date) || Number.isNaN(tags.date.getTime()))) {
      throw new TypeError("tags.date, when provided, must be a valid Date.");
    }
    if (tags.creationTime !== void 0 && tags.creationTime !== null && (!(tags.creationTime instanceof Date) || Number.isNaN(tags.creationTime.getTime()))) {
      throw new TypeError("tags.creationTime, when provided, must be a valid Date or null.");
    }
    if (tags.beatsPerMinute !== void 0 && (!Number.isInteger(tags.beatsPerMinute) || tags.beatsPerMinute <= 0)) {
      throw new TypeError("tags.beatsPerMinute, when provided, must be a positive integer.");
    }
    if (tags.lyrics !== void 0 && typeof tags.lyrics !== "string") {
      throw new TypeError("tags.lyrics, when provided, must be a string.");
    }
    if (tags.images !== void 0) {
      if (!Array.isArray(tags.images)) {
        throw new TypeError("tags.images, when provided, must be an array.");
      }
      for (const image of tags.images) {
        if (!image || typeof image !== "object") {
          throw new TypeError("Each image in tags.images must be an object.");
        }
        if (!(image.data instanceof Uint8Array)) {
          throw new TypeError("Each image.data must be a Uint8Array.");
        }
        if (typeof image.mimeType !== "string") {
          throw new TypeError("Each image.mimeType must be a string.");
        }
        if (!["coverFront", "coverBack", "unknown"].includes(image.kind)) {
          throw new TypeError("Each image.kind must be 'coverFront', 'coverBack', or 'unknown'.");
        }
        if (image.name !== void 0 && typeof image.name !== "string") {
          throw new TypeError("Each image.name, when provided, must be a string.");
        }
        if (image.description !== void 0 && typeof image.description !== "string") {
          throw new TypeError("Each image.description, when provided, must be a string.");
        }
      }
    }
    if (tags.comment !== void 0 && typeof tags.comment !== "string") {
      throw new TypeError("tags.comment, when provided, must be a string.");
    }
    if (tags.raw !== void 0) {
      if (!tags.raw || typeof tags.raw !== "object") {
        throw new TypeError("tags.raw, when provided, must be an object.");
      }
      for (const value of Object.values(tags.raw)) {
        if (value !== null && typeof value !== "string" && !(Array.isArray(value) && value.every((x) => typeof x === "string")) && !(value instanceof Uint8Array) && !(Array.isArray(value) && value.every((x) => x instanceof Uint8Array)) && !(value instanceof RichImageData) && !(value instanceof AttachedFile) && !isRecordStringString(value)) {
          throw new TypeError("Each value in tags.raw must be a string, string array, Uint8Array, Uint8Array array, RichImageData, AttachedFile, Record<string, string>, or null.");
        }
      }
    }
  };
  var DEFAULT_TRACK_DISPOSITION = {
    default: true,
    primary: true,
    forced: false,
    original: false,
    commentary: false,
    hearingImpaired: false,
    visuallyImpaired: false
  };
  var validateTrackDisposition = (disposition) => {
    if (!disposition || typeof disposition !== "object") {
      throw new TypeError("disposition must be an object.");
    }
    if (disposition.default !== void 0 && typeof disposition.default !== "boolean") {
      throw new TypeError("disposition.default must be a boolean.");
    }
    if (disposition.primary !== void 0 && typeof disposition.primary !== "boolean") {
      throw new TypeError("disposition.primary must be a boolean.");
    }
    if (disposition.forced !== void 0 && typeof disposition.forced !== "boolean") {
      throw new TypeError("disposition.forced must be a boolean.");
    }
    if (disposition.original !== void 0 && typeof disposition.original !== "boolean") {
      throw new TypeError("disposition.original must be a boolean.");
    }
    if (disposition.commentary !== void 0 && typeof disposition.commentary !== "boolean") {
      throw new TypeError("disposition.commentary must be a boolean.");
    }
    if (disposition.hearingImpaired !== void 0 && typeof disposition.hearingImpaired !== "boolean") {
      throw new TypeError("disposition.hearingImpaired must be a boolean.");
    }
    if (disposition.visuallyImpaired !== void 0 && typeof disposition.visuallyImpaired !== "boolean") {
      throw new TypeError("disposition.visuallyImpaired must be a boolean.");
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/shared/bitstream.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Bitstream = class _Bitstream {
    constructor(bytes2) {
      this.bytes = bytes2;
      this.pos = 0;
    }
    seekToByte(byteOffset) {
      this.pos = 8 * byteOffset;
    }
    readBit() {
      const byteIndex = Math.floor(this.pos / 8);
      const byte = this.bytes[byteIndex] ?? 0;
      const bitIndex = 7 - (this.pos & 7);
      const bit = (byte & 1 << bitIndex) >> bitIndex;
      this.pos++;
      return bit;
    }
    readBits(n) {
      if (n === 1) {
        return this.readBit();
      }
      let result = 0;
      for (let i = 0; i < n; i++) {
        result = 2 * result + this.readBit();
      }
      return result;
    }
    writeBits(n, value) {
      const end = this.pos + n;
      for (let i = this.pos; i < end; i++) {
        const byteIndex = Math.floor(i / 8);
        let byte = this.bytes[byteIndex];
        const bitIndex = 7 - (i & 7);
        const bit = Math.floor(value / 2 ** (end - i - 1)) & 1;
        byte &= ~(1 << bitIndex);
        byte |= bit << bitIndex;
        this.bytes[byteIndex] = byte;
      }
      this.pos = end;
    }
    copyBits(n, other) {
      let i = 0;
      for (i; i < n - 7; i += 8) {
        this.writeBits(8, other.readBits(8));
      }
      const leftover = n - i;
      if (leftover > 0) {
        this.writeBits(leftover, other.readBits(leftover));
      }
    }
    readAlignedByte() {
      if (this.pos % 8 !== 0) {
        throw new Error("Bitstream is not byte-aligned.");
      }
      const byteIndex = this.pos / 8;
      const byte = this.bytes[byteIndex] ?? 0;
      this.pos += 8;
      return byte;
    }
    skipBits(n) {
      this.pos += n;
    }
    getBitsLeft() {
      return this.bytes.length * 8 - this.pos;
    }
    clone() {
      const clone = new _Bitstream(this.bytes);
      clone.pos = this.pos;
      return clone;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/shared/aac-misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var aacFrequencyTable = [
    96e3,
    88200,
    64e3,
    48e3,
    44100,
    32e3,
    24e3,
    22050,
    16e3,
    12e3,
    11025,
    8e3,
    7350
  ];
  var aacChannelMap = [-1, 1, 2, 3, 4, 5, 6, 8];
  var generalAudioObjectTypes = [1, 2, 3, 4, 6, 7, 17, 19, 20, 21, 22];
  var parseAacAudioSpecificConfig = (bytes2) => {
    if (!bytes2 || bytes2.byteLength < 2) {
      throw new TypeError("AAC description must be at least 2 bytes long.");
    }
    const bitstream = new Bitstream(bytes2);
    const objectType = readAacObjectType(bitstream);
    const { frequencyIndex, sampleRate } = readAacSamplingFrequency(bitstream);
    const channelConfiguration = bitstream.readBits(4);
    let numberOfChannels = null;
    if (channelConfiguration >= 1 && channelConfiguration <= 7) {
      numberOfChannels = aacChannelMap[channelConfiguration];
    }
    let coreObjectType = objectType;
    let psPresent = false;
    let outputSampleRate = sampleRate;
    if (objectType === 5 || objectType === 29) {
      psPresent = objectType === 29;
      outputSampleRate = readAacSamplingFrequency(bitstream).sampleRate;
      coreObjectType = readAacObjectType(bitstream);
      if (coreObjectType === 22) {
        bitstream.skipBits(4);
      }
    }
    let frameLength = 1024;
    let programConfigElement = null;
    if (generalAudioObjectTypes.includes(coreObjectType)) {
      frameLength = bitstream.readBits(1) ? 960 : 1024;
      if (channelConfiguration === 0) {
        if (bitstream.readBits(1)) {
          bitstream.skipBits(14);
        }
        bitstream.skipBits(1);
        programConfigElement = readAacProgramConfigElement(bitstream);
        numberOfChannels = getAacProgramConfigElementChannelCount(programConfigElement);
      }
    }
    if (objectType !== 5 && objectType !== 29) {
      while (bitstream.getBitsLeft() > 15) {
        const searchStart = bitstream.pos;
        if (bitstream.readBits(11) !== 695) {
          bitstream.pos = searchStart + 1;
          continue;
        }
        if (readAacObjectType(bitstream) === 5 && bitstream.readBits(1)) {
          outputSampleRate = readAacSamplingFrequency(bitstream).sampleRate;
          if (bitstream.getBitsLeft() > 11 && bitstream.readBits(11) === 1352) {
            psPresent = !!bitstream.readBits(1);
          }
        }
        break;
      }
    }
    if (numberOfChannels !== null && numberOfChannels > 1) {
      psPresent = false;
    }
    return {
      objectType,
      coreObjectType,
      frequencyIndex,
      channelConfiguration,
      coreSampleRate: sampleRate,
      outputSampleRate,
      outputNumberOfChannels: psPresent && numberOfChannels === 1 ? 2 : numberOfChannels,
      frameLength,
      programConfigElement
    };
  };
  var readAacObjectType = (bitstream) => {
    const objectType = bitstream.readBits(5);
    return objectType === 31 ? 32 + bitstream.readBits(6) : objectType;
  };
  var readAacSamplingFrequency = (bitstream) => {
    const frequencyIndex = bitstream.readBits(4);
    if (frequencyIndex === 15) {
      return {
        frequencyIndex,
        sampleRate: bitstream.readBits(24)
      };
    }
    return {
      frequencyIndex,
      sampleRate: frequencyIndex < aacFrequencyTable.length ? aacFrequencyTable[frequencyIndex] : null
    };
  };
  var buildAacAudioSpecificConfig = (config) => {
    const usesSbr = config.objectType === 5 || config.objectType === 29;
    const usesPs = config.objectType === 29;
    const coreSampleRate = usesSbr ? config.outputSampleRate / 2 : config.outputSampleRate;
    const coreNumberOfChannels = usesPs ? 1 : config.outputNumberOfChannels;
    const channelConfiguration = config.programConfigElement ? 0 : aacChannelMap.indexOf(coreNumberOfChannels);
    if (channelConfiguration === -1) {
      throw new TypeError(`Unsupported number of channels: ${config.outputNumberOfChannels}`);
    }
    let bitCount = 5 + 4 + 4 + 3;
    if (config.objectType >= 32) {
      bitCount += 6;
    }
    if (findAacFrequencyIndex(coreSampleRate) === 15) {
      bitCount += 24;
    }
    if (usesSbr) {
      bitCount += 4 + 5;
      if (findAacFrequencyIndex(config.outputSampleRate) === 15) {
        bitCount += 24;
      }
    }
    const byteCount = Math.ceil(bitCount / 8) + (config.programConfigElement ? getMaxPceByteLength(config.programConfigElement) : 0);
    const bytes2 = new Uint8Array(byteCount);
    const bitstream = new Bitstream(bytes2);
    writeAacObjectType(bitstream, config.objectType);
    writeAacSamplingFrequency(bitstream, coreSampleRate);
    bitstream.writeBits(4, channelConfiguration);
    if (usesSbr) {
      writeAacSamplingFrequency(bitstream, config.outputSampleRate);
      writeAacObjectType(bitstream, 2);
    }
    bitstream.writeBits(3, 0);
    if (config.programConfigElement) {
      writeAacProgramConfigElement(bitstream, config.programConfigElement);
    }
    return bytes2.subarray(0, Math.ceil(bitstream.pos / 8));
  };
  var writeAacObjectType = (bitstream, objectType) => {
    if (objectType < 32) {
      bitstream.writeBits(5, objectType);
    } else {
      bitstream.writeBits(5, 31);
      bitstream.writeBits(6, objectType - 32);
    }
  };
  var writeAacSamplingFrequency = (bitstream, sampleRate) => {
    const frequencyIndex = findAacFrequencyIndex(sampleRate);
    bitstream.writeBits(4, frequencyIndex);
    if (frequencyIndex === 15) {
      bitstream.writeBits(24, sampleRate);
    }
  };
  var findAacFrequencyIndex = (sampleRate) => {
    const index = aacFrequencyTable.indexOf(sampleRate);
    return index === -1 ? 15 : index;
  };
  var getMaxPceByteLength = (programConfigElement) => {
    return 64 + programConfigElement.comment.byteLength;
  };
  var writeAacProgramConfigElement = (bitstream, pce) => {
    bitstream.writeBits(4, pce.elementInstanceTag);
    bitstream.writeBits(2, pce.objectType);
    bitstream.writeBits(4, pce.samplingFrequencyIndex);
    bitstream.writeBits(4, pce.frontElements.length);
    bitstream.writeBits(4, pce.sideElements.length);
    bitstream.writeBits(4, pce.backElements.length);
    bitstream.writeBits(2, pce.lfeElementTags.length);
    bitstream.writeBits(3, pce.assocDataElementTags.length);
    bitstream.writeBits(4, pce.ccElements.length);
    bitstream.writeBits(1, +(pce.monoMixdownElementNumber !== null));
    if (pce.monoMixdownElementNumber !== null) {
      bitstream.writeBits(4, pce.monoMixdownElementNumber);
    }
    bitstream.writeBits(1, +(pce.stereoMixdownElementNumber !== null));
    if (pce.stereoMixdownElementNumber !== null) {
      bitstream.writeBits(4, pce.stereoMixdownElementNumber);
    }
    bitstream.writeBits(1, +(pce.matrixMixdown !== null));
    if (pce.matrixMixdown) {
      bitstream.writeBits(2, pce.matrixMixdown.index);
      bitstream.writeBits(1, +pce.matrixMixdown.pseudoSurroundEnabled);
    }
    for (const element of [...pce.frontElements, ...pce.sideElements, ...pce.backElements]) {
      bitstream.writeBits(1, +element.isCpe);
      bitstream.writeBits(4, element.tagSelect);
    }
    for (const tag of [...pce.lfeElementTags, ...pce.assocDataElementTags]) {
      bitstream.writeBits(4, tag);
    }
    for (const element of pce.ccElements) {
      bitstream.writeBits(1, +element.isIndependentlySwitched);
      bitstream.writeBits(4, element.tagSelect);
    }
    bitstream.pos = 8 * Math.ceil(bitstream.pos / 8);
    bitstream.writeBits(8, pce.comment.byteLength);
    bitstream.bytes.set(pce.comment, bitstream.pos / 8);
    bitstream.pos += 8 * pce.comment.byteLength;
  };
  var readAdtsProgramConfigElement = (rawDataBlock) => {
    const bitstream = new Bitstream(rawDataBlock);
    if (bitstream.readBits(3) !== 5) {
      return null;
    }
    const programConfigElement = readAacProgramConfigElement(bitstream);
    const size = bitstream.pos / 8;
    if (size > rawDataBlock.byteLength) {
      throw new Error("Invalid ADTS frame: its program config element extends past the end of the frame.");
    }
    return {
      programConfigElement,
      size
      // In bytes, within the raw data block
    };
  };
  var readAacProgramConfigElement = (bitstream) => {
    const elementInstanceTag = bitstream.readBits(4);
    const objectType = bitstream.readBits(2);
    const samplingFrequencyIndex = bitstream.readBits(4);
    const frontElementCount = bitstream.readBits(4);
    const sideElementCount = bitstream.readBits(4);
    const backElementCount = bitstream.readBits(4);
    const lfeElementCount = bitstream.readBits(2);
    const assocDataElementCount = bitstream.readBits(3);
    const ccElementCount = bitstream.readBits(4);
    const monoMixdownElementNumber = bitstream.readBits(1) ? bitstream.readBits(4) : null;
    const stereoMixdownElementNumber = bitstream.readBits(1) ? bitstream.readBits(4) : null;
    const matrixMixdown = bitstream.readBits(1) ? {
      index: bitstream.readBits(2),
      pseudoSurroundEnabled: !!bitstream.readBits(1)
    } : null;
    const readChannelElements = (count) => Array.from({ length: count }, () => ({
      isCpe: !!bitstream.readBits(1),
      tagSelect: bitstream.readBits(4)
    }));
    const frontElements = readChannelElements(frontElementCount);
    const sideElements = readChannelElements(sideElementCount);
    const backElements = readChannelElements(backElementCount);
    const lfeElementTags = Array.from({ length: lfeElementCount }, () => bitstream.readBits(4));
    const assocDataElementTags = Array.from({ length: assocDataElementCount }, () => bitstream.readBits(4));
    const ccElements = Array.from({ length: ccElementCount }, () => ({
      isIndependentlySwitched: !!bitstream.readBits(1),
      tagSelect: bitstream.readBits(4)
    }));
    bitstream.pos = 8 * Math.ceil(bitstream.pos / 8);
    const commentLength = bitstream.readBits(8);
    const comment = bitstream.bytes.slice(bitstream.pos / 8, bitstream.pos / 8 + commentLength);
    bitstream.pos += 8 * commentLength;
    return {
      elementInstanceTag,
      objectType,
      samplingFrequencyIndex,
      frontElements,
      sideElements,
      backElements,
      lfeElementTags,
      assocDataElementTags,
      ccElements,
      monoMixdownElementNumber,
      stereoMixdownElementNumber,
      matrixMixdown,
      comment
    };
  };
  var getAacProgramConfigElementChannelCount = (pce) => {
    const elements = [...pce.frontElements, ...pce.sideElements, ...pce.backElements];
    return elements.reduce((count, element) => count + (element.isCpe ? 2 : 1), pce.lfeElementTags.length);
  };

  // ../../../node_modules/mediabunny/dist/modules/shared/mp3-misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var MP3_FRAME_HEADER_SIZE = 4;
  var XingFlags;
  (function(XingFlags2) {
    XingFlags2[XingFlags2["FrameCount"] = 1] = "FrameCount";
    XingFlags2[XingFlags2["FileSize"] = 2] = "FileSize";
    XingFlags2[XingFlags2["Toc"] = 4] = "Toc";
    XingFlags2[XingFlags2["Quality"] = 8] = "Quality";
  })(XingFlags || (XingFlags = {}));

  // ../../../node_modules/mediabunny/dist/modules/shared/ac3-misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var AC3_SAMPLE_RATES = [48e3, 44100, 32e3];
  var EAC3_REDUCED_SAMPLE_RATES = [24e3, 22050, 16e3];

  // ../../../node_modules/mediabunny/dist/modules/shared/truehd-misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var TRUEHD_MAJOR_SYNC_WORD = 4168249274;

  // ../../../node_modules/mediabunny/dist/modules/src/version.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var VERSION = "1.66.7";
  var VERSIONED_NAME = `Mediabunny v${VERSION}`;

  // ../../../node_modules/mediabunny/dist/modules/src/demuxer.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Demuxer = class {
    constructor(input) {
      this.input = input;
    }
    dispose() {
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/packet.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var PLACEHOLDER_DATA = /* @__PURE__ */ new Uint8Array(0);
  var EncodedPacket = class _EncodedPacket {
    /** Creates a new {@link EncodedPacket} from raw bytes and timing information. */
    constructor(data, type, timestamp, duration, sequenceNumber = -1, byteLength, sideData) {
      this.data = data;
      this.type = type;
      this.timestamp = timestamp;
      this.duration = duration;
      this.sequenceNumber = sequenceNumber;
      if (data === PLACEHOLDER_DATA && byteLength === void 0) {
        throw new Error("Internal error: byteLength must be explicitly provided when constructing metadata-only packets.");
      }
      if (byteLength === void 0) {
        byteLength = data.byteLength;
      }
      if (!(data instanceof Uint8Array)) {
        throw new TypeError("data must be a Uint8Array.");
      }
      if (type !== "key" && type !== "delta") {
        throw new TypeError('type must be either "key" or "delta".');
      }
      if (!Number.isFinite(timestamp)) {
        throw new TypeError("timestamp must be a number.");
      }
      if (!Number.isFinite(duration) || duration < 0) {
        throw new TypeError("duration must be a non-negative number.");
      }
      if (!Number.isFinite(sequenceNumber)) {
        throw new TypeError("sequenceNumber must be a number.");
      }
      if (!Number.isInteger(byteLength) || byteLength < 0) {
        throw new TypeError("byteLength must be a non-negative integer.");
      }
      if (sideData !== void 0 && (typeof sideData !== "object" || !sideData)) {
        throw new TypeError("sideData, when provided, must be an object.");
      }
      if (sideData?.alpha !== void 0 && !(sideData.alpha instanceof Uint8Array)) {
        throw new TypeError("sideData.alpha, when provided, must be a Uint8Array.");
      }
      if (sideData?.alphaByteLength !== void 0 && (!Number.isInteger(sideData.alphaByteLength) || sideData.alphaByteLength < 0)) {
        throw new TypeError("sideData.alphaByteLength, when provided, must be a non-negative integer.");
      }
      this.byteLength = byteLength;
      this.sideData = sideData ?? {};
      if (this.sideData.alpha && this.sideData.alphaByteLength === void 0) {
        this.sideData.alphaByteLength = this.sideData.alpha.byteLength;
      }
    }
    /**
     * If this packet is a metadata-only packet. Metadata-only packets don't contain their packet data. They are the
     * result of retrieving packets with {@link PacketRetrievalOptions.metadataOnly} set to `true`.
     */
    get isMetadataOnly() {
      return this.data === PLACEHOLDER_DATA;
    }
    /** The timestamp of this packet in microseconds. */
    get microsecondTimestamp() {
      return Math.trunc(SECOND_TO_MICROSECOND_FACTOR * this.timestamp);
    }
    /** The duration of this packet in microseconds. */
    get microsecondDuration() {
      return Math.trunc(SECOND_TO_MICROSECOND_FACTOR * this.duration);
    }
    /** Converts this packet to an
     * [`EncodedVideoChunk`](https://developer.mozilla.org/en-US/docs/Web/API/EncodedVideoChunk) for use with the
     * WebCodecs API. */
    toEncodedVideoChunk() {
      if (this.isMetadataOnly) {
        throw new TypeError("Metadata-only packets cannot be converted to a video chunk.");
      }
      if (typeof EncodedVideoChunk === "undefined") {
        throw new Error("EncodedVideoChunk is not available in this environment.");
      }
      return new EncodedVideoChunk({
        data: this.data,
        type: this.type,
        timestamp: this.microsecondTimestamp,
        duration: this.microsecondDuration
      });
    }
    /**
     * Converts this packet to an
     * [`EncodedVideoChunk`](https://developer.mozilla.org/en-US/docs/Web/API/EncodedVideoChunk) for use with the
     * WebCodecs API, using the alpha side data instead of the color data. Throws if no alpha side data is defined.
     */
    alphaToEncodedVideoChunk(type = this.type) {
      if (!this.sideData.alpha) {
        throw new TypeError("This packet does not contain alpha side data.");
      }
      if (this.isMetadataOnly) {
        throw new TypeError("Metadata-only packets cannot be converted to a video chunk.");
      }
      if (typeof EncodedVideoChunk === "undefined") {
        throw new Error("EncodedVideoChunk is not available in this environment.");
      }
      return new EncodedVideoChunk({
        data: this.sideData.alpha,
        type,
        timestamp: this.microsecondTimestamp,
        duration: this.microsecondDuration
      });
    }
    /** Converts this packet to an
     * [`EncodedAudioChunk`](https://developer.mozilla.org/en-US/docs/Web/API/EncodedAudioChunk) for use with the
     * WebCodecs API. */
    toEncodedAudioChunk() {
      if (this.isMetadataOnly) {
        throw new TypeError("Metadata-only packets cannot be converted to an audio chunk.");
      }
      if (typeof EncodedAudioChunk === "undefined") {
        throw new Error("EncodedAudioChunk is not available in this environment.");
      }
      return new EncodedAudioChunk({
        data: this.data,
        type: this.type,
        timestamp: this.microsecondTimestamp,
        duration: this.microsecondDuration
      });
    }
    /**
     * Creates an {@link EncodedPacket} from an
     * [`EncodedVideoChunk`](https://developer.mozilla.org/en-US/docs/Web/API/EncodedVideoChunk) or
     * [`EncodedAudioChunk`](https://developer.mozilla.org/en-US/docs/Web/API/EncodedAudioChunk). This method is useful
     * for converting chunks from the WebCodecs API to `EncodedPacket` instances.
     */
    static fromEncodedChunk(chunk, sideData) {
      if (!(chunk instanceof EncodedVideoChunk || chunk instanceof EncodedAudioChunk)) {
        throw new TypeError("chunk must be an EncodedVideoChunk or EncodedAudioChunk.");
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      return new _EncodedPacket(data, chunk.type, chunk.timestamp / 1e6, (chunk.duration ?? 0) / 1e6, void 0, void 0, sideData);
    }
    /** Clones this packet while optionally modifying the new packet's data. */
    clone(options) {
      if (options !== void 0 && (typeof options !== "object" || options === null)) {
        throw new TypeError("options, when provided, must be an object.");
      }
      if (options?.data !== void 0 && !(options.data instanceof Uint8Array)) {
        throw new TypeError("options.data, when provided, must be a Uint8Array.");
      }
      if (options?.type !== void 0 && options.type !== "key" && options.type !== "delta") {
        throw new TypeError('options.type, when provided, must be either "key" or "delta".');
      }
      if (options?.timestamp !== void 0 && !Number.isFinite(options.timestamp)) {
        throw new TypeError("options.timestamp, when provided, must be a number.");
      }
      if (options?.duration !== void 0 && !Number.isFinite(options.duration)) {
        throw new TypeError("options.duration, when provided, must be a number.");
      }
      if (options?.sequenceNumber !== void 0 && !Number.isFinite(options.sequenceNumber)) {
        throw new TypeError("options.sequenceNumber, when provided, must be a number.");
      }
      if (options?.sideData !== void 0 && (typeof options.sideData !== "object" || options.sideData === null)) {
        throw new TypeError("options.sideData, when provided, must be an object.");
      }
      return new _EncodedPacket(options?.data ?? this.data, options?.type ?? this.type, options?.timestamp ?? this.timestamp, options?.duration ?? this.duration, options?.sequenceNumber ?? this.sequenceNumber, options?.data?.byteLength ?? this.byteLength, options?.sideData ?? this.sideData);
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/isobmff/isobmff-misc.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var TIMESTAMP_OFFSET = 2082844800;
  var buildIsobmffMimeType = (info) => {
    const base = info.hasVideo ? "video/" : info.hasAudio ? "audio/" : "application/";
    let string = base + (info.isQuickTime ? "quicktime" : "mp4");
    if (info.codecStrings.length > 0) {
      const uniqueCodecMimeTypes = [...new Set(info.codecStrings)];
      string += `; codecs="${uniqueCodecMimeTypes.join(", ")}"`;
    }
    return string;
  };
  var parsePsshBoxContents = (contents) => {
    if (contents.length < 24) {
      throw new Error("Invalid pssh box: too small.");
    }
    const view2 = toDataView(contents);
    let pos = 0;
    const version = view2.getUint8(pos);
    pos += 1;
    pos += 3;
    const systemId = bytesToHexString(contents.subarray(pos, pos + 16));
    pos += 16;
    let keyIds = null;
    if (version > 0) {
      const kidCount = view2.getUint32(pos);
      pos += 4;
      if (pos + 16 * kidCount + 4 > contents.length) {
        throw new Error("Invalid pssh box: key ID count exceeds box size.");
      }
      if (kidCount > 0) {
        keyIds = [];
        for (let i = 0; i < kidCount; i++) {
          keyIds.push(bytesToHexString(contents.subarray(pos, pos + 16)));
          pos += 16;
        }
      }
    }
    const dataSize = view2.getUint32(pos);
    pos += 4;
    return {
      systemId,
      keyIds,
      data: contents.slice(pos, pos + dataSize)
    };
  };
  var psshBoxesAreEqual = (a, b) => {
    if (a.systemId !== b.systemId || !uint8ArraysAreEqual(a.data, b.data)) {
      return false;
    }
    const aKeyIds = a.keyIds;
    const bKeyIds = b.keyIds;
    if (!aKeyIds || !bKeyIds) {
      return aKeyIds === bKeyIds;
    }
    return aKeyIds.length === bKeyIds.length && aKeyIds.every((keyId, i) => keyId === bKeyIds[i]);
  };

  // ../../../node_modules/mediabunny/dist/modules/src/isobmff/isobmff-reader.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var MIN_BOX_HEADER_SIZE = 8;
  var MAX_BOX_HEADER_SIZE = 16;
  var readBoxHeader = (slice) => {
    let totalSize = readU32Be(slice);
    const name = readAscii(slice, 4);
    let headerSize = 8;
    const hasLargeSize = totalSize === 1;
    if (hasLargeSize) {
      totalSize = readU64Be(slice);
      headerSize = 16;
    }
    const contentSize = totalSize - headerSize;
    if (contentSize < 0) {
      return null;
    }
    return { name, totalSize, headerSize, contentSize };
  };
  var readFixed_16_16 = (slice) => {
    return readI32Be(slice) / 65536;
  };
  var readFixed_2_30 = (slice) => {
    return readI32Be(slice) / 1073741824;
  };
  var readIsomVariableInteger = (slice) => {
    let result = 0;
    for (let i = 0; i < 4; i++) {
      result <<= 7;
      const nextByte = readU8(slice);
      result |= nextByte & 127;
      if ((nextByte & 128) === 0) {
        break;
      }
    }
    return result;
  };
  var readEsDescriptor = (slice) => {
    const tag = readU8(slice);
    if (tag !== 3) {
      throw new Error("Invalid esds: expected ES_Descriptor.");
    }
    readIsomVariableInteger(slice);
    slice.skip(2);
    const mixed = readU8(slice);
    const streamDependenceFlag = (mixed & 128) !== 0;
    const urlFlag = (mixed & 64) !== 0;
    const ocrStreamFlag = (mixed & 32) !== 0;
    if (streamDependenceFlag) {
      slice.skip(2);
    }
    if (urlFlag) {
      const urlLength = readU8(slice);
      slice.skip(urlLength);
    }
    if (ocrStreamFlag) {
      slice.skip(2);
    }
    const decoderConfigTag = readU8(slice);
    if (decoderConfigTag !== 4) {
      throw new Error("Invalid esds: expected DecoderConfigDescriptor.");
    }
    const decoderConfigDescriptorLength = readIsomVariableInteger(slice);
    const payloadStart = slice.filePos;
    const objectTypeIndication = readU8(slice);
    slice.skip(1 + 3 + 4 + 4);
    let decoderSpecificInfo = null;
    if (decoderConfigDescriptorLength > slice.filePos - payloadStart) {
      const decoderSpecificInfoTag = readU8(slice);
      if (decoderSpecificInfoTag !== 5) {
        throw new Error("Invalid esds: expected DecoderSpecificInfo.");
      }
      const decoderSpecificInfoLength = readIsomVariableInteger(slice);
      decoderSpecificInfo = readBytes(slice, decoderSpecificInfoLength);
    }
    return {
      objectTypeIndication,
      decoderSpecificInfo
    };
  };
  var readMetadataStringShort = (slice) => {
    let stringLength = readU16Be(slice);
    slice.skip(2);
    stringLength = Math.min(stringLength, slice.remainingLength);
    return textDecoder.decode(readBytes(slice, stringLength));
  };
  var readDataBox = (slice) => {
    const header = readBoxHeader(slice);
    if (!header || header.name !== "data") {
      return null;
    }
    if (header.contentSize < 8 || slice.remainingLength < 8) {
      return null;
    }
    const typeIndicator = readU32Be(slice);
    slice.skip(4);
    const data = readBytes(slice, header.contentSize - 8);
    switch (typeIndicator) {
      case 1:
        return textDecoder.decode(data);
      // UTF-8
      case 2:
        return new TextDecoder("utf-16be").decode(data);
      // UTF-16-BE
      case 13:
        return new RichImageData(data, "image/jpeg");
      case 14:
        return new RichImageData(data, "image/png");
      case 27:
        return new RichImageData(data, "image/bmp");
      default:
        return data;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/aes.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var AES_128_BLOCK_SIZE = 16;
  var Te4 = new Uint32Array(256);
  var Td0 = new Uint32Array(256);
  var Td1 = new Uint32Array(256);
  var Td2 = new Uint32Array(256);
  var Td3 = new Uint32Array(256);
  var Td4 = new Uint32Array(256);
  var rcon = new Uint32Array(10);
  var tablesGenerated = false;
  var generateAesTables = () => {
    const sbox = new Uint8Array(256);
    const log = new Uint8Array(256);
    const pow = new Uint8Array(256);
    for (let i = 0, p = 1; i < 256; i++) {
      pow[i] = p;
      log[p] = i;
      p = p ^ p << 1 ^ (p & 128 ? 283 : 0);
    }
    const mul = (a, b) => a && b ? pow[(log[a] + log[b]) % 255] : 0;
    sbox[0] = 99;
    for (let i = 1; i < 256; i++) {
      const x = pow[255 - log[i]];
      let s = x ^ x << 1 ^ x << 2 ^ x << 3 ^ x << 4;
      s = s >>> 8 ^ s & 255 ^ 99;
      sbox[i] = s;
    }
    for (let i = 0; i < 256; i++) {
      const s = sbox[i];
      const is = sbox.indexOf(i);
      Te4[i] = s << 24 | s << 16 | s << 8 | s;
      Td4[i] = is << 24 | is << 16 | is << 8 | is;
      const b0 = mul(is, 14);
      const b1 = mul(is, 9);
      const b2 = mul(is, 13);
      const b3 = mul(is, 11);
      const w = b0 << 24 | b1 << 16 | b2 << 8 | b3;
      Td0[i] = w;
      Td1[i] = w >>> 8 | w << 24;
      Td2[i] = w >>> 16 | w << 16;
      Td3[i] = w >>> 24 | w << 8;
    }
    let r = 1;
    for (let i = 0; i < 10; i++) {
      rcon[i] = r << 24;
      r = r << 1 ^ (r & 128 ? 283 : 0);
    }
    tablesGenerated = true;
  };
  var Aes128CbcContext = class {
    constructor() {
      this.roundkey = new Uint32Array(44);
      this.iv = new Uint32Array(AES_128_BLOCK_SIZE / Uint32Array.BYTES_PER_ELEMENT);
      this.in = new Uint8Array(AES_128_BLOCK_SIZE);
      this.out = new Uint8Array(AES_128_BLOCK_SIZE);
      this.inView = new DataView(this.in.buffer);
      this.outView = new DataView(this.out.buffer);
    }
    init({ key: key2, iv }) {
      assert(key2.byteLength === 16);
      assert(iv.byteLength === 16);
      if (!tablesGenerated) {
        generateAesTables();
      }
      const keyView = new DataView(key2.buffer, key2.byteOffset, key2.byteLength);
      const ivView = new DataView(iv.buffer, iv.byteOffset, iv.byteLength);
      this.roundkey[0] = keyView.getUint32(0, false);
      this.roundkey[1] = keyView.getUint32(4, false);
      this.roundkey[2] = keyView.getUint32(8, false);
      this.roundkey[3] = keyView.getUint32(12, false);
      this.iv[0] = ivView.getUint32(0, false);
      this.iv[1] = ivView.getUint32(4, false);
      this.iv[2] = ivView.getUint32(8, false);
      this.iv[3] = ivView.getUint32(12, false);
      for (let index = 4; index < 44; index += 4) {
        const temp = this.roundkey[index - 1];
        this.roundkey[index] = this.roundkey[index - 4] ^ Te4[temp >>> 16 & 255] & 4278190080 ^ Te4[temp >>> 8 & 255] & 16711680 ^ Te4[temp >>> 0 & 255] & 65280 ^ Te4[temp >>> 24 & 255] & 255 ^ rcon[index / 4 - 1];
        this.roundkey[index + 1] = this.roundkey[index - 3] ^ this.roundkey[index];
        this.roundkey[index + 2] = this.roundkey[index - 2] ^ this.roundkey[index + 1];
        this.roundkey[index + 3] = this.roundkey[index - 1] ^ this.roundkey[index + 2];
      }
      for (let i = 0, j = 40; i < j; i += 4, j -= 4) {
        for (let k = 0; k < 4; k++) {
          const temp = this.roundkey[i + k];
          this.roundkey[i + k] = this.roundkey[j + k];
          this.roundkey[j + k] = temp;
        }
      }
      for (let index = 4; index < 40; index += 4) {
        for (let k = 0; k < 4; k++) {
          const rk = this.roundkey[index + k];
          this.roundkey[index + k] = Td0[Te4[rk >>> 24 & 255] & 255] ^ Td1[Te4[rk >>> 16 & 255] & 255] ^ Td2[Te4[rk >>> 8 & 255] & 255] ^ Td3[Te4[rk >>> 0 & 255] & 255];
        }
      }
    }
    decrypt() {
      let s0 = this.inView.getUint32(0, false) ^ this.roundkey[0];
      let s1 = this.inView.getUint32(4, false) ^ this.roundkey[1];
      let s2 = this.inView.getUint32(8, false) ^ this.roundkey[2];
      let s3 = this.inView.getUint32(12, false) ^ this.roundkey[3];
      const temp0 = this.inView.getUint32(0, false);
      const temp1 = this.inView.getUint32(4, false);
      const temp2 = this.inView.getUint32(8, false);
      const temp3 = this.inView.getUint32(12, false);
      let t0, t1, t2, t3;
      for (let round = 1; round < 10; round++) {
        const offset = round * 4;
        t0 = Td0[s0 >>> 24] ^ Td1[s3 >>> 16 & 255] ^ Td2[s2 >>> 8 & 255] ^ Td3[s1 & 255] ^ this.roundkey[offset];
        t1 = Td0[s1 >>> 24] ^ Td1[s0 >>> 16 & 255] ^ Td2[s3 >>> 8 & 255] ^ Td3[s2 & 255] ^ this.roundkey[offset + 1];
        t2 = Td0[s2 >>> 24] ^ Td1[s1 >>> 16 & 255] ^ Td2[s0 >>> 8 & 255] ^ Td3[s3 & 255] ^ this.roundkey[offset + 2];
        t3 = Td0[s3 >>> 24] ^ Td1[s2 >>> 16 & 255] ^ Td2[s1 >>> 8 & 255] ^ Td3[s0 & 255] ^ this.roundkey[offset + 3];
        s0 = t0;
        s1 = t1;
        s2 = t2;
        s3 = t3;
      }
      const f0 = Td4[s0 >>> 24 & 255] & 4278190080 ^ Td4[s3 >>> 16 & 255] & 16711680 ^ Td4[s2 >>> 8 & 255] & 65280 ^ Td4[s1 >>> 0 & 255] & 255 ^ this.roundkey[40];
      const f1 = Td4[s1 >>> 24 & 255] & 4278190080 ^ Td4[s0 >>> 16 & 255] & 16711680 ^ Td4[s3 >>> 8 & 255] & 65280 ^ Td4[s2 >>> 0 & 255] & 255 ^ this.roundkey[41];
      const f2 = Td4[s2 >>> 24 & 255] & 4278190080 ^ Td4[s1 >>> 16 & 255] & 16711680 ^ Td4[s0 >>> 8 & 255] & 65280 ^ Td4[s3 >>> 0 & 255] & 255 ^ this.roundkey[42];
      const f3 = Td4[s3 >>> 24 & 255] & 4278190080 ^ Td4[s2 >>> 16 & 255] & 16711680 ^ Td4[s1 >>> 8 & 255] & 65280 ^ Td4[s0 >>> 0 & 255] & 255 ^ this.roundkey[43];
      this.outView.setUint32(0, f0 ^ this.iv[0], false);
      this.outView.setUint32(4, f1 ^ this.iv[1], false);
      this.outView.setUint32(8, f2 ^ this.iv[2], false);
      this.outView.setUint32(12, f3 ^ this.iv[3], false);
      this.iv[0] = temp0;
      this.iv[1] = temp1;
      this.iv[2] = temp2;
      this.iv[3] = temp3;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/isobmff/isobmff-demuxer.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var TRUEHD_CHANNEL_ASSIGNMENT_COUNTS = [2, 1, 1, 2, 2, 2, 2, 1, 1, 2, 2, 1, 1];
  var MAX_BOX_NESTING_DEPTH = 64;
  var IsobmffDemuxer = class _IsobmffDemuxer extends Demuxer {
    constructor(input) {
      super(input);
      this.moovSlice = null;
      this.currentTrack = null;
      this.tracks = [];
      this.idToTrack = /* @__PURE__ */ new Map();
      this.metadataPromise = null;
      this.movieTimescale = -1;
      this.movieDurationInTimescale = -1;
      this.movieMatrix = IDENTITY_MATRIX;
      this.isQuickTime = false;
      this.metadataTags = {};
      this.currentMetadataKeys = null;
      this.isFragmented = false;
      this.fragmentTrackDefaults = /* @__PURE__ */ new Map();
      this.psshBoxes = [];
      this.currentFragment = null;
      this.isReadingTraf = false;
      this.currentFragmentTrackState = null;
      this.lastReadFragment = null;
      this.fragmentSummaries = /* @__PURE__ */ new Map();
      this.decryptionKeyCache = /* @__PURE__ */ new Map();
      this.boxNestingDepth = 0;
      this.reader = input._reader;
    }
    async getTrackBackings() {
      await this.readMetadata();
      return this.tracks.map((track) => track.trackBacking);
    }
    async getMimeType() {
      await this.readMetadata();
      const backings = await this.getTrackBackings();
      const codecStrings = await Promise.all(backings.map((x) => x.getDecoderConfig().then((c) => c?.codec ?? null)));
      return buildIsobmffMimeType({
        isQuickTime: this.isQuickTime,
        hasVideo: this.tracks.some((x) => x.info?.type === "video"),
        hasAudio: this.tracks.some((x) => x.info?.type === "audio"),
        codecStrings: codecStrings.filter(Boolean)
      });
    }
    async getMetadataTags() {
      await this.readMetadata();
      return this.metadataTags;
    }
    readMetadata() {
      return this.metadataPromise ??= (async () => {
        let currentPos = 0;
        let lookForMfraBox = false;
        let foundMovieBoxes = false;
        while (true) {
          let slice = this.reader.requestSliceRange(currentPos, MIN_BOX_HEADER_SIZE, MAX_BOX_HEADER_SIZE);
          if (isThenable(slice))
            slice = await slice;
          if (!slice)
            break;
          const startPos = currentPos;
          const boxInfo = readBoxHeader(slice);
          if (!boxInfo) {
            break;
          }
          if ((boxInfo.name === "ftyp" || boxInfo.name === "styp") && slice.remainingLength >= 4) {
            const majorBrand = readAscii(slice, 4);
            this.isQuickTime = majorBrand === "qt  ";
          } else if (boxInfo.name === "moov") {
            let moovSlice = this.reader.requestSlice(slice.filePos, boxInfo.contentSize);
            if (isThenable(moovSlice))
              moovSlice = await moovSlice;
            if (!moovSlice)
              break;
            this.moovSlice = moovSlice;
            this.readContiguousBoxes(this.moovSlice);
            if (this.movieTimescale === -1) {
              throw new Error("Invalid moov box: missing mvhd box.");
            }
            const iTunSmpb = this.metadataTags.raw?.["iTunSMPB"];
            for (const track of this.tracks) {
              if (typeof iTunSmpb === "string" && track.info?.type === "audio" && track.info.codec === "aac" && track.timestampOffset === 0) {
                const priming = Number.parseInt(iTunSmpb.trim().split(/\s+/)[1] ?? "", 16);
                if (priming > 0) {
                  const primingInSeconds = priming / track.info.sampleRate;
                  track.timestampOffset = Math.round(primingInSeconds * track.timescale);
                }
              }
              const previousSegmentDurationsInSeconds = track.editListPreviousSegmentDurations / this.movieTimescale;
              track.timestampOffset -= Math.round(previousSegmentDurationsInSeconds * track.timescale);
            }
            lookForMfraBox = this.isFragmented && this.reader.fileSize !== null && this.reader.fileSize > startPos + boxInfo.totalSize;
            foundMovieBoxes = true;
            break;
          } else if (boxInfo.name === "moof") {
            if (!this.input._initInput) {
              throw new Error('"moof" box encountered with no "moov" box present; this file is likely a Segment as described in ISO/IEC 14496-12 Section 8.16. A separate init file that contains a "moov" box is required to read this file, please provide it using InputOptions.initInput.');
            }
            await this.copyMetadataFromInitInput(this.input._initInput);
            lookForMfraBox = false;
            foundMovieBoxes = true;
            break;
          }
          currentPos = startPos + boxInfo.totalSize;
        }
        if (!foundMovieBoxes) {
          if (!this.input._initInput) {
            throw new Error('No "moov" box found; the file is invalid or incomplete.');
          }
          await this.copyMetadataFromInitInput(this.input._initInput);
        }
        if (lookForMfraBox) {
          assert(this.reader.fileSize !== null);
          let lastWordSlice = this.reader.requestSlice(this.reader.fileSize - 4, 4);
          if (isThenable(lastWordSlice))
            lastWordSlice = await lastWordSlice;
          assert(lastWordSlice);
          const lastWord = readU32Be(lastWordSlice);
          const potentialMfraPos = this.reader.fileSize - lastWord;
          if (potentialMfraPos >= 0 && potentialMfraPos <= this.reader.fileSize - MAX_BOX_HEADER_SIZE) {
            let mfraHeaderSlice = this.reader.requestSliceRange(potentialMfraPos, MIN_BOX_HEADER_SIZE, MAX_BOX_HEADER_SIZE);
            if (isThenable(mfraHeaderSlice))
              mfraHeaderSlice = await mfraHeaderSlice;
            if (mfraHeaderSlice) {
              const boxInfo = readBoxHeader(mfraHeaderSlice);
              if (boxInfo && boxInfo.name === "mfra") {
                let mfraSlice = this.reader.requestSlice(mfraHeaderSlice.filePos, boxInfo.contentSize);
                if (isThenable(mfraSlice))
                  mfraSlice = await mfraSlice;
                if (mfraSlice) {
                  this.readContiguousBoxes(mfraSlice);
                }
              }
            }
          }
        }
        for (const track of this.tracks) {
          const table = track.fragmentLookupTable;
          table.sort((a, b) => a.timestamp - b.timestamp);
          let writeIndex = 0;
          for (const entry of table) {
            if (writeIndex === 0 || entry.timestamp !== table[writeIndex - 1].timestamp) {
              table[writeIndex++] = entry;
            }
          }
          table.length = writeIndex;
        }
      })();
    }
    async copyMetadataFromInitInput(initInput) {
      const initDemuxer = await initInput._getDemuxer();
      if (initDemuxer.constructor !== _IsobmffDemuxer) {
        throw new Error("Init input must match the input's format.");
      }
      await initDemuxer.readMetadata();
      this.movieTimescale = initDemuxer.movieTimescale;
      this.movieDurationInTimescale = initDemuxer.movieDurationInTimescale;
      this.movieMatrix = initDemuxer.movieMatrix;
      this.metadataTags = initDemuxer.metadataTags;
      this.isFragmented = true;
      this.fragmentTrackDefaults = initDemuxer.fragmentTrackDefaults;
      this.psshBoxes = initDemuxer.psshBoxes;
      for (const foreignTrack of initDemuxer.tracks) {
        const track = {
          id: foreignTrack.id,
          demuxer: this,
          trackBacking: null,
          disposition: foreignTrack.disposition,
          timescale: foreignTrack.timescale,
          durationInMediaTimescale: foreignTrack.durationInMediaTimescale,
          durationInMovieTimescale: foreignTrack.durationInMovieTimescale,
          matrix: foreignTrack.matrix,
          internalCodecId: foreignTrack.internalCodecId,
          name: foreignTrack.name,
          languageCode: foreignTrack.languageCode,
          sampleTableByteOffset: null,
          sampleTable: null,
          fragmentLookupTable: [],
          fragmentPositionCache: [],
          editListPreviousSegmentDurations: foreignTrack.editListPreviousSegmentDurations,
          timestampOffset: foreignTrack.timestampOffset,
          encryptionInfo: foreignTrack.encryptionInfo,
          encryptionAuxInfo: null,
          frmaCodecString: null,
          maxBitrate: foreignTrack.maxBitrate,
          avgBitrate: foreignTrack.avgBitrate,
          info: foreignTrack.info
        };
        if (foreignTrack.trackBacking) {
          assert(track.info);
          if (track.info.type === "video" && track.info.width !== -1) {
            const videoTrack = track;
            track.trackBacking = new IsobmffVideoTrackBacking(videoTrack);
            this.tracks.push(track);
            this.idToTrack.set(track.id, track);
          } else if (track.info.type === "audio" && track.info.numberOfChannels !== -1) {
            const audioTrack = track;
            track.trackBacking = new IsobmffAudioTrackBacking(audioTrack);
            this.tracks.push(track);
            this.idToTrack.set(track.id, track);
          }
        } else {
        }
      }
    }
    getSampleTableForTrack(internalTrack) {
      if (internalTrack.sampleTable) {
        return internalTrack.sampleTable;
      }
      const sampleTable = {
        sampleTimingEntries: [],
        sampleCompositionTimeOffsets: [],
        sampleSizes: [],
        sampleCount: 0,
        cumulativeSampleSizes: null,
        keySampleIndices: null,
        chunkOffsets: [],
        sampleToChunk: [],
        sortedCompositionTimeOffsets: null
      };
      internalTrack.sampleTable = sampleTable;
      if (internalTrack.sampleTableByteOffset === null) {
        return sampleTable;
      }
      assert(this.moovSlice);
      const stblContainerSlice = this.moovSlice.slice(internalTrack.sampleTableByteOffset);
      this.currentTrack = internalTrack;
      try {
        this.traverseBox(stblContainerSlice);
      } catch (error) {
        internalTrack.sampleTable = null;
        throw error;
      } finally {
        this.currentTrack = null;
      }
      const lastTimingEntry = last(sampleTable.sampleTimingEntries);
      const lastChunkEntryIndex = binarySearchLessOrEqual(sampleTable.sampleToChunk, sampleTable.chunkOffsets.length - 1, (x) => x.startChunkIndex);
      const lastChunkEntry = sampleTable.sampleToChunk[lastChunkEntryIndex];
      sampleTable.sampleCount = Math.min(sampleTable.sampleCount, lastTimingEntry ? lastTimingEntry.startIndex + lastTimingEntry.count : 0, lastChunkEntry ? lastChunkEntry.startSampleIndex + (sampleTable.chunkOffsets.length - lastChunkEntry.startChunkIndex) * lastChunkEntry.samplesPerChunk : 0);
      capEntryCounts(sampleTable.sampleTimingEntries, sampleTable.sampleCount);
      capEntryCounts(sampleTable.sampleCompositionTimeOffsets, sampleTable.sampleCount);
      const isPcmCodec = internalTrack.info?.type === "audio" && internalTrack.info.codec && PCM_AUDIO_CODECS.includes(internalTrack.info.codec);
      if (isPcmCodec && sampleTable.sampleCompositionTimeOffsets.length === 0 && sampleTable.sampleTimingEntries.length > 0) {
        assert(internalTrack.info?.type === "audio");
        const pcmInfo = parsePcmCodec(internalTrack.info.codec);
        const newSampleTimingEntries = [];
        const newSampleSizes = [];
        for (let i = 0; i < sampleTable.sampleToChunk.length; i++) {
          const chunkEntry = sampleTable.sampleToChunk[i];
          const nextEntry = sampleTable.sampleToChunk[i + 1];
          const chunkCount = Math.min(nextEntry ? nextEntry.startChunkIndex : Infinity, sampleTable.chunkOffsets.length) - chunkEntry.startChunkIndex;
          const newStartSampleIndex = newSampleSizes.length;
          for (let j = 0; j < chunkCount; j++) {
            const startSampleIndex = chunkEntry.startSampleIndex + j * chunkEntry.samplesPerChunk;
            const endSampleIndex = startSampleIndex + chunkEntry.samplesPerChunk;
            const startTimingEntryIndex = binarySearchLessOrEqual(sampleTable.sampleTimingEntries, startSampleIndex, (x) => x.startIndex);
            const startTimingEntry = sampleTable.sampleTimingEntries[startTimingEntryIndex];
            const endTimingEntryIndex = binarySearchLessOrEqual(sampleTable.sampleTimingEntries, endSampleIndex, (x) => x.startIndex);
            const endTimingEntry = sampleTable.sampleTimingEntries[endTimingEntryIndex];
            const firstSampleTimestamp = startTimingEntry.startDecodeTimestamp + (startSampleIndex - startTimingEntry.startIndex) * startTimingEntry.delta;
            const lastSampleTimestamp = endTimingEntry.startDecodeTimestamp + (endSampleIndex - endTimingEntry.startIndex) * endTimingEntry.delta;
            const delta = lastSampleTimestamp - firstSampleTimestamp;
            const lastSampleTimingEntry = last(newSampleTimingEntries);
            if (lastSampleTimingEntry && lastSampleTimingEntry.delta === delta) {
              lastSampleTimingEntry.count++;
            } else {
              newSampleTimingEntries.push({
                startIndex: newSampleSizes.length,
                startDecodeTimestamp: firstSampleTimestamp,
                count: 1,
                delta
              });
            }
            const frameCount = Math.round(delta * internalTrack.info.sampleRate / internalTrack.timescale);
            const chunkSize = frameCount * pcmInfo.sampleSize * internalTrack.info.numberOfChannels;
            newSampleSizes.push(chunkSize);
          }
          chunkEntry.startSampleIndex = newStartSampleIndex;
          chunkEntry.samplesPerChunk = 1;
        }
        sampleTable.sampleTimingEntries = newSampleTimingEntries;
        sampleTable.sampleSizes = newSampleSizes;
        sampleTable.sampleCount = newSampleSizes.length;
      }
      if (sampleTable.sampleCompositionTimeOffsets.length > 0) {
        const entries = sampleTable.sampleCompositionTimeOffsets;
        const lastEntry = last(entries);
        const coveredSampleCount = lastEntry.startIndex + lastEntry.count;
        if (coveredSampleCount < sampleTable.sampleCount) {
          entries.push({
            startIndex: coveredSampleCount,
            count: sampleTable.sampleCount - coveredSampleCount,
            offset: 0,
            startTimestamp: -1,
            lastTimestamp: -1,
            maxLastTimestamp: -1
          });
        }
        const sortedEntries = entries.filter((entry) => entry.count > 0);
        const timingEntries = sampleTable.sampleTimingEntries;
        let timingEntryIndex = 0;
        const getDecodeTimestampAhead = (sampleIndex) => {
          while (timingEntryIndex + 1 < timingEntries.length && timingEntries[timingEntryIndex + 1].startIndex <= sampleIndex) {
            timingEntryIndex++;
          }
          const timingEntry = timingEntries[timingEntryIndex];
          return timingEntry.startDecodeTimestamp + (sampleIndex - timingEntry.startIndex) * timingEntry.delta;
        };
        for (const entry of sortedEntries) {
          const lastSampleIndex = entry.startIndex + entry.count - 1;
          entry.startTimestamp = getDecodeTimestampAhead(entry.startIndex) + entry.offset;
          entry.lastTimestamp = getDecodeTimestampAhead(lastSampleIndex) + entry.offset;
        }
        sortedEntries.sort((a, b) => a.startTimestamp - b.startTimestamp || a.startIndex - b.startIndex);
        let maxLastTimestamp = -Infinity;
        for (const entry of sortedEntries) {
          maxLastTimestamp = Math.max(maxLastTimestamp, entry.lastTimestamp);
          entry.maxLastTimestamp = maxLastTimestamp;
        }
        sampleTable.sortedCompositionTimeOffsets = sortedEntries;
      } else {
      }
      if (sampleTable.sampleSizes.length > 1) {
        sampleTable.cumulativeSampleSizes = [0];
        for (let i = 0; i < sampleTable.sampleSizes.length; i++) {
          sampleTable.cumulativeSampleSizes.push(sampleTable.cumulativeSampleSizes[i] + sampleTable.sampleSizes[i]);
        }
      }
      return sampleTable;
    }
    readFragment(startPos) {
      if (this.lastReadFragment?.moofOffset === startPos) {
        return this.lastReadFragment.promise;
      }
      const promise = (async () => {
        let headerSlice = this.reader.requestSliceRange(startPos, MIN_BOX_HEADER_SIZE, MAX_BOX_HEADER_SIZE);
        if (isThenable(headerSlice))
          headerSlice = await headerSlice;
        assert(headerSlice);
        const moofBoxInfo = readBoxHeader(headerSlice);
        assert(moofBoxInfo?.name === "moof");
        let entireSlice = this.reader.requestSlice(startPos, moofBoxInfo.totalSize);
        if (isThenable(entireSlice))
          entireSlice = await entireSlice;
        if (!entireSlice)
          return null;
        this.traverseBox(entireSlice);
        const fragment = this.currentFragment;
        assert(fragment && fragment.moofOffset === startPos);
        this.currentFragment = null;
        this.fragmentSummaries.set(startPos, {
          moofSize: fragment.moofSize,
          trackIds: new Set(fragment.trackData.keys())
        });
        for (const [, trackData] of fragment.trackData) {
          const track = trackData.track;
          const { fragmentPositionCache } = track;
          if (!trackData.startTimestampIsFinal) {
            const lookupEntryIndex = binarySearchExact(track.fragmentLookupTable, fragment.moofOffset, (x) => x.moofOffset);
            const lookupEntry = track.fragmentLookupTable[lookupEntryIndex];
            const lookupEntryIsValid = lookupEntry && trackData.trunSampleCounts.length >= lookupEntry.trunNumber && trackData.trunSampleCounts[lookupEntry.trunNumber - 1] >= lookupEntry.sampleNumber;
            if (lookupEntryIsValid) {
              let sampleIndex = 0;
              for (let i = 1; i < lookupEntry.trunNumber; i++) {
                sampleIndex += trackData.trunSampleCounts[i - 1];
              }
              sampleIndex += lookupEntry.sampleNumber - 1;
              const sample = trackData.samples[sampleIndex];
              assert(sample);
              const timestampOffset = lookupEntry.timestamp - sample.presentationTimestamp;
              offsetFragmentTrackDataByTimestamp(trackData, timestampOffset);
            } else {
              const lastCacheIndex = binarySearchLessOrEqual(fragmentPositionCache, fragment.moofOffset - 1, (x) => x.moofOffset);
              if (lastCacheIndex !== -1) {
                const lastCache = fragmentPositionCache[lastCacheIndex];
                offsetFragmentTrackDataByTimestamp(trackData, lastCache.endDecodeTimestamp);
              } else {
                const lastTimingEntry = last(this.getSampleTableForTrack(track).sampleTimingEntries);
                if (lastTimingEntry) {
                  const { startDecodeTimestamp, count, delta } = lastTimingEntry;
                  offsetFragmentTrackDataByTimestamp(trackData, startDecodeTimestamp + count * delta);
                }
              }
            }
            trackData.startTimestampIsFinal = true;
          }
          const insertionIndex = binarySearchLessOrEqual(fragmentPositionCache, trackData.startTimestamp, (x) => x.startTimestamp);
          const previousEntry = fragmentPositionCache[insertionIndex];
          const nextEntry = fragmentPositionCache[insertionIndex + 1];
          if ((!previousEntry || previousEntry.moofOffset < fragment.moofOffset) && (!nextEntry || nextEntry.moofOffset > fragment.moofOffset)) {
            fragmentPositionCache.splice(insertionIndex + 1, 0, {
              moofOffset: fragment.moofOffset,
              startTimestamp: trackData.startTimestamp,
              endDecodeTimestamp: trackData.endDecodeTimestamp,
              hasKeyFrame: trackData.firstKeyFrameTimestamp !== null
            });
          }
          if (trackData.encryptionAuxInfo && track.encryptionInfo) {
            const entries = await resolveEncryptionAuxInfo(this.reader, track.encryptionInfo, trackData.encryptionAuxInfo);
            for (let i = 0; i < Math.min(trackData.samples.length, entries.length); i++) {
              const entry = entries[i];
              trackData.samples[i].encryption = entry;
            }
          }
        }
        return fragment;
      })();
      this.lastReadFragment = {
        moofOffset: startPos,
        promise
      };
      promise.catch(() => {
        if (this.lastReadFragment?.promise === promise) {
          this.lastReadFragment = null;
        }
      });
      return promise;
    }
    readContiguousBoxes(slice) {
      if (this.boxNestingDepth === MAX_BOX_NESTING_DEPTH) {
        throw new Error("Invalid file: boxes are nested too deeply.");
      }
      const startIndex = slice.filePos;
      this.boxNestingDepth++;
      try {
        while (slice.filePos - startIndex <= slice.length - MIN_BOX_HEADER_SIZE) {
          const foundBox = this.traverseBox(slice);
          if (!foundBox) {
            break;
          }
        }
      } finally {
        this.boxNestingDepth--;
      }
    }
    // eslint-disable-next-line @stylistic/generator-star-spacing
    *iterateContiguousBoxes(slice) {
      const startIndex = slice.filePos;
      while (slice.filePos - startIndex <= slice.length - MIN_BOX_HEADER_SIZE) {
        const startPos = slice.filePos;
        const boxInfo = readBoxHeader(slice);
        if (!boxInfo) {
          break;
        }
        yield { boxInfo, slice };
        slice.filePos = startPos + boxInfo.totalSize;
      }
    }
    traverseBox(slice) {
      const startPos = slice.filePos;
      const boxInfo = readBoxHeader(slice);
      if (!boxInfo) {
        return false;
      }
      const contentStartPos = slice.filePos;
      const boxEndPos = startPos + boxInfo.totalSize;
      switch (boxInfo.name) {
        case "mdia":
        case "minf":
        case "dinf":
        case "mfra":
        case "edts":
        case "sinf":
        case "schi":
          {
            this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
          }
          ;
          break;
        case "mvhd":
          {
            const version = readU8(slice);
            slice.skip(3);
            let creationTime;
            if (version === 1) {
              creationTime = readU64Be(slice);
              slice.skip(8);
              this.movieTimescale = readU32Be(slice);
              this.movieDurationInTimescale = readU64Be(slice);
            } else {
              creationTime = readU32Be(slice);
              slice.skip(4);
              this.movieTimescale = readU32Be(slice);
              this.movieDurationInTimescale = readU32Be(slice);
            }
            if (creationTime !== 0) {
              this.metadataTags.creationTime = new Date(1e3 * (creationTime - TIMESTAMP_OFFSET));
            } else {
            }
            if (this.movieTimescale === 0) {
              throw new Error("Invalid mvhd box: timescale must not be 0.");
            }
            slice.skip(4 + 2 + 2 + 2 * 4);
            this.movieMatrix = readMatrix(slice);
          }
          ;
          break;
        case "trak":
          {
            if (this.currentFragment || this.currentTrack) {
              break;
            }
            const track = {
              id: -1,
              demuxer: this,
              trackBacking: null,
              disposition: {
                ...DEFAULT_TRACK_DISPOSITION,
                primary: false
              },
              info: null,
              timescale: -1,
              durationInMovieTimescale: -1,
              durationInMediaTimescale: -1,
              matrix: IDENTITY_MATRIX,
              internalCodecId: null,
              name: null,
              languageCode: UNDETERMINED_LANGUAGE,
              sampleTableByteOffset: -1,
              sampleTable: null,
              fragmentLookupTable: [],
              fragmentPositionCache: [],
              editListPreviousSegmentDurations: 0,
              timestampOffset: 0,
              encryptionInfo: null,
              encryptionAuxInfo: null,
              frmaCodecString: null,
              maxBitrate: null,
              avgBitrate: null
            };
            this.currentTrack = track;
            this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            if (track.id !== -1 && track.timescale !== -1 && track.info !== null && track.sampleTableByteOffset !== -1) {
              if (track.info.type === "video" && track.info.width !== -1) {
                const videoTrack = track;
                track.trackBacking = new IsobmffVideoTrackBacking(videoTrack);
                this.tracks.push(track);
                this.idToTrack.set(track.id, track);
              } else if (track.info.type === "audio" && track.info.numberOfChannels !== -1) {
                const audioTrack = track;
                track.trackBacking = new IsobmffAudioTrackBacking(audioTrack);
                this.tracks.push(track);
                this.idToTrack.set(track.id, track);
              }
            }
            this.currentTrack = null;
          }
          ;
          break;
        case "tkhd":
          {
            const track = this.currentTrack;
            if (!track || this.currentFragment) {
              break;
            }
            const version = readU8(slice);
            const flags = readU24Be(slice);
            const trackEnabled = !!(flags & 1);
            track.disposition.default = trackEnabled;
            if (version === 0) {
              slice.skip(8);
              track.id = readU32Be(slice);
              slice.skip(4);
              track.durationInMovieTimescale = readU32Be(slice);
            } else if (version === 1) {
              slice.skip(16);
              track.id = readU32Be(slice);
              slice.skip(4);
              track.durationInMovieTimescale = readU64Be(slice);
            } else {
              throw new Error(`Incorrect track header version ${version}.`);
            }
            slice.skip(2 * 4 + 2 + 2 + 2 + 2);
            const trackMatrix = readMatrix(slice);
            track.matrix = multiplyMatrices(trackMatrix, this.movieMatrix);
          }
          ;
          break;
        case "elst":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            const version = readU8(slice);
            slice.skip(3);
            let relevantEntryFound = false;
            let previousSegmentDurations = 0;
            const entryCount = readU32Be(slice);
            for (let i = 0; i < entryCount; i++) {
              const segmentDuration = version === 1 ? readU64Be(slice) : readU32Be(slice);
              const mediaTime = version === 1 ? readI64Be(slice) : readI32Be(slice);
              const mediaRate = readFixed_16_16(slice);
              if (relevantEntryFound) {
                Logging._warn("Unsupported edit list: multiple edits are not currently supported. Only using first edit.");
                break;
              }
              if (mediaTime === -1) {
                previousSegmentDurations += segmentDuration;
                continue;
              }
              if (mediaRate !== 1) {
                Logging._warn("Unsupported edit list entry: media rate must be 1.");
                break;
              }
              track.editListPreviousSegmentDurations = previousSegmentDurations;
              track.timestampOffset = mediaTime;
              relevantEntryFound = true;
            }
          }
          ;
          break;
        case "mdhd":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            const version = readU8(slice);
            slice.skip(3);
            if (version === 0) {
              slice.skip(8);
              track.timescale = readU32Be(slice);
              track.durationInMediaTimescale = readU32Be(slice);
            } else if (version === 1) {
              slice.skip(16);
              track.timescale = readU32Be(slice);
              track.durationInMediaTimescale = readU64Be(slice);
            }
            if (track.durationInMediaTimescale === 2 ** (version === 1 ? 64 : 32) - 1) {
              track.durationInMediaTimescale = -1;
            }
            if (track.timescale === 0) {
              throw new Error("Invalid mdhd box: timescale must not be 0.");
            }
            let language = readU16Be(slice);
            if (language > 0) {
              track.languageCode = "";
              for (let i = 0; i < 3; i++) {
                track.languageCode = String.fromCharCode(96 + (language & 31)) + track.languageCode;
                language >>= 5;
              }
              if (!isIso639Dash2LanguageCode(track.languageCode)) {
                track.languageCode = UNDETERMINED_LANGUAGE;
              }
            }
          }
          ;
          break;
        case "hdlr":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            slice.skip(8);
            const handlerType = readAscii(slice, 4);
            if (handlerType === "vide") {
              track.info = {
                type: "video",
                width: -1,
                height: -1,
                squarePixelWidth: -1,
                squarePixelHeight: -1,
                codec: null,
                codecDescription: null,
                colorSpace: { ...EMPTY_COLOR_SPACE },
                avcType: null,
                avcCodecInfo: null,
                hevcType: null,
                hevcCodecInfo: null,
                vp9CodecInfo: null,
                av1CodecInfo: null,
                proresCodecInfo: null,
                proresFormat: null
              };
            } else if (handlerType === "soun") {
              track.info = {
                type: "audio",
                numberOfChannels: -1,
                sampleRate: -1,
                codec: null,
                codecDescription: null,
                aacCodecInfo: null,
                dtsFormat: null,
                pcmLittleEndian: false,
                pcmSampleSize: null
              };
            }
          }
          ;
          break;
        case "stbl":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            track.sampleTableByteOffset = startPos;
            this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
          }
          ;
          break;
        case "stsd":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (track.info === null || track.sampleTable) {
              break;
            }
            const stsdVersion = readU8(slice);
            slice.skip(3);
            const entries = readU32Be(slice);
            for (let i = 0; i < entries; i++) {
              const sampleBoxStartPos = slice.filePos;
              const sampleBoxInfo = readBoxHeader(slice);
              if (!sampleBoxInfo) {
                break;
              }
              track.internalCodecId = sampleBoxInfo.name;
              const lowercaseBoxName = sampleBoxInfo.name.toLowerCase();
              if (track.info.type === "video") {
                slice.skip(6 * 1 + 2 + 2 + 2 + 3 * 4);
                track.info.width = readU16Be(slice);
                track.info.height = readU16Be(slice);
                track.info.squarePixelWidth = track.info.width;
                track.info.squarePixelHeight = track.info.height;
                slice.skip(4 + 4 + 4 + 2 + 32 + 2 + 2);
                track.frmaCodecString = null;
                this.readContiguousBoxes(slice.slice(slice.filePos, sampleBoxStartPos + sampleBoxInfo.totalSize - slice.filePos));
                const codecName = lowercaseBoxName === "encv" ? track.frmaCodecString : lowercaseBoxName;
                track.frmaCodecString = null;
                if (codecName === "avc1" || codecName === "avc3") {
                  track.info.codec = "avc";
                  track.info.avcType = codecName === "avc1" ? 1 : 3;
                } else if (codecName === "hvc1" || codecName === "hev1") {
                  track.info.codec = "hevc";
                  track.info.hevcType = codecName;
                } else if (codecName === "vp08") {
                  track.info.codec = "vp8";
                } else if (codecName === "vp09") {
                  track.info.codec = "vp9";
                } else if (codecName === "av01") {
                  track.info.codec = "av1";
                } else if (PRORES_FOURCCS.includes(lowercaseBoxName)) {
                  track.info.codec = "prores";
                  track.info.proresFormat = lowercaseBoxName;
                } else if (codecName === null) {
                  Logging._warn(`Unknown encrypted video codec due to missing frma box.`);
                } else {
                  Logging._warn(`Unsupported video codec (sample entry type '${sampleBoxInfo.name}').`);
                }
              } else {
                slice.skip(6 * 1 + 2);
                const version = readU16Be(slice);
                slice.skip(3 * 2);
                let channelCount = readU16Be(slice);
                let sampleSize = readU16Be(slice);
                slice.skip(2 * 2);
                let sampleRate = readU32Be(slice) / 65536;
                let lpcmFlags = null;
                if (stsdVersion === 0 && version > 0) {
                  if (version === 1) {
                    slice.skip(4);
                    sampleSize = 8 * readU32Be(slice);
                    slice.skip(2 * 4);
                  } else if (version === 2) {
                    slice.skip(4);
                    sampleRate = readF64Be(slice);
                    channelCount = readU32Be(slice);
                    slice.skip(4);
                    sampleSize = readU32Be(slice);
                    lpcmFlags = readU32Be(slice);
                    slice.skip(2 * 4);
                  }
                }
                track.info.numberOfChannels = channelCount;
                track.info.sampleRate = sampleRate || track.timescale;
                track.frmaCodecString = null;
                this.readContiguousBoxes(slice.slice(slice.filePos, sampleBoxStartPos + sampleBoxInfo.totalSize - slice.filePos));
                const codecName = lowercaseBoxName === "enca" ? track.frmaCodecString : lowercaseBoxName;
                track.frmaCodecString = null;
                if (codecName === "mp4a") {
                } else if (codecName === ".mp3") {
                  track.info.codec = "mp3";
                } else if (codecName === "opus") {
                  track.info.codec = "opus";
                  track.info.sampleRate = OPUS_SAMPLE_RATE;
                } else if (codecName === "flac") {
                  track.info.codec = "flac";
                } else if (codecName === "ulaw") {
                  track.info.codec = "ulaw";
                } else if (codecName === "alaw") {
                  track.info.codec = "alaw";
                } else if (codecName === "ac-3") {
                  track.info.codec = "ac3";
                } else if (codecName === "ec-3") {
                  track.info.codec = "eac3";
                } else if (DTS_FOURCCS.includes(codecName)) {
                  track.info.codec = "dts";
                  track.info.dtsFormat = codecName;
                } else if (codecName === "mlpa") {
                  track.info.codec = "truehd";
                } else if (codecName === "twos") {
                  if (sampleSize === 8) {
                    track.info.codec = "pcm-s8";
                  } else if (sampleSize === 16) {
                    track.info.codec = track.info.pcmLittleEndian ? "pcm-s16" : "pcm-s16be";
                  } else {
                    Logging._warn(`Unsupported sample size ${sampleSize} for codec 'twos'.`);
                    track.info.codec = null;
                  }
                } else if (codecName === "sowt") {
                  if (sampleSize === 8) {
                    track.info.codec = "pcm-s8";
                  } else if (sampleSize === 16) {
                    track.info.codec = "pcm-s16";
                  } else {
                    Logging._warn(`Unsupported sample size ${sampleSize} for codec 'sowt'.`);
                    track.info.codec = null;
                  }
                } else if (codecName === "raw ") {
                  track.info.codec = "pcm-u8";
                } else if (codecName === "in24") {
                  track.info.codec = track.info.pcmLittleEndian ? "pcm-s24" : "pcm-s24be";
                } else if (codecName === "in32") {
                  track.info.codec = track.info.pcmLittleEndian ? "pcm-s32" : "pcm-s32be";
                } else if (codecName === "fl32") {
                  track.info.codec = track.info.pcmLittleEndian ? "pcm-f32" : "pcm-f32be";
                } else if (codecName === "fl64") {
                  track.info.codec = track.info.pcmLittleEndian ? "pcm-f64" : "pcm-f64be";
                } else if (codecName === "ipcm") {
                  const pcmSampleSize = track.info.pcmSampleSize;
                  if (track.info.pcmLittleEndian) {
                    if (pcmSampleSize === 16) {
                      track.info.codec = "pcm-s16";
                    } else if (pcmSampleSize === 24) {
                      track.info.codec = "pcm-s24";
                    } else if (pcmSampleSize === 32) {
                      track.info.codec = "pcm-s32";
                    } else {
                      Logging._warn(`Invalid ipcm sample size ${pcmSampleSize}.`);
                      track.info.codec = null;
                    }
                  } else {
                    if (pcmSampleSize === 16) {
                      track.info.codec = "pcm-s16be";
                    } else if (pcmSampleSize === 24) {
                      track.info.codec = "pcm-s24be";
                    } else if (pcmSampleSize === 32) {
                      track.info.codec = "pcm-s32be";
                    } else {
                      Logging._warn(`Invalid ipcm sample size ${pcmSampleSize}.`);
                      track.info.codec = null;
                    }
                  }
                } else if (codecName === "fpcm") {
                  const pcmSampleSize = track.info.pcmSampleSize;
                  if (track.info.pcmLittleEndian) {
                    if (pcmSampleSize === 32) {
                      track.info.codec = "pcm-f32";
                    } else if (pcmSampleSize === 64) {
                      track.info.codec = "pcm-f64";
                    } else {
                      Logging._warn(`Invalid fpcm sample size ${pcmSampleSize}.`);
                      track.info.codec = null;
                    }
                  } else {
                    if (pcmSampleSize === 32) {
                      track.info.codec = "pcm-f32be";
                    } else if (pcmSampleSize === 64) {
                      track.info.codec = "pcm-f64be";
                    } else {
                      Logging._warn(`Invalid fpcm sample size ${pcmSampleSize}.`);
                      track.info.codec = null;
                    }
                  }
                } else if (codecName === "lpcm" && lpcmFlags !== null) {
                  const bytesPerSample = sampleSize + 7 >> 3;
                  const isFloat = Boolean(lpcmFlags & 1);
                  const isBigEndian = Boolean(lpcmFlags & 2);
                  const sFlags = lpcmFlags & 4 ? -1 : 0;
                  if (sampleSize > 0 && sampleSize <= 64) {
                    if (isFloat) {
                      if (sampleSize === 32) {
                        track.info.codec = isBigEndian ? "pcm-f32be" : "pcm-f32";
                      } else if (sampleSize === 64) {
                        track.info.codec = isBigEndian ? "pcm-f64be" : "pcm-f64";
                      }
                    } else {
                      if (sFlags & 1 << bytesPerSample - 1) {
                        if (bytesPerSample === 1) {
                          track.info.codec = "pcm-s8";
                        } else if (bytesPerSample === 2) {
                          track.info.codec = isBigEndian ? "pcm-s16be" : "pcm-s16";
                        } else if (bytesPerSample === 3) {
                          track.info.codec = isBigEndian ? "pcm-s24be" : "pcm-s24";
                        } else if (bytesPerSample === 4) {
                          track.info.codec = isBigEndian ? "pcm-s32be" : "pcm-s32";
                        }
                      } else {
                        if (bytesPerSample === 1) {
                          track.info.codec = "pcm-u8";
                        }
                      }
                    }
                  }
                  if (track.info.codec === null) {
                    Logging._warn("Unsupported PCM format.");
                  }
                } else if (codecName === null) {
                  Logging._warn(`Unknown encrypted audio codec due to missing frma box.`);
                } else {
                  Logging._warn(`Unsupported audio codec (sample entry type '${sampleBoxInfo.name}').`);
                }
              }
              slice.filePos = sampleBoxStartPos + sampleBoxInfo.totalSize;
            }
          }
          ;
          break;
        case "frma":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            const format = readAscii(slice, 4);
            const lowercase = format.toLowerCase();
            track.frmaCodecString = lowercase;
          }
          ;
          break;
        case "schm":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            slice.skip(4);
            const schemeType = readAscii(slice, 4);
            if (schemeType === "cenc" || schemeType === "cens" || schemeType === "cbcs") {
              track.encryptionInfo = {
                scheme: schemeType,
                defaultKid: null,
                defaultIsProtected: null,
                defaultPerSampleIvSize: null,
                defaultConstantIv: null,
                defaultCryptByteBlock: null,
                defaultSkipByteBlock: null
              };
            } else {
              Logging._warn(`Unsupported encryption scheme '${schemeType}'.`);
            }
          }
          ;
          break;
        case "tenc":
          {
            const track = this.currentTrack;
            if (!track || !track.encryptionInfo) {
              break;
            }
            const version = readU8(slice);
            slice.skip(3);
            slice.skip(1);
            const patternByte = readU8(slice);
            if (version > 0) {
              track.encryptionInfo.defaultCryptByteBlock = patternByte >> 4;
              track.encryptionInfo.defaultSkipByteBlock = patternByte & 15;
            } else {
              track.encryptionInfo.defaultCryptByteBlock = 0;
              track.encryptionInfo.defaultSkipByteBlock = 0;
            }
            track.encryptionInfo.defaultIsProtected = readU8(slice) !== 0;
            track.encryptionInfo.defaultPerSampleIvSize = readU8(slice);
            track.encryptionInfo.defaultKid = bytesToHexString(readBytes(slice, 16));
            if (track.encryptionInfo.defaultPerSampleIvSize > 16) {
              throw new Error("Invalid tenc box: IV size must not exceed 16 bytes.");
            }
            if (track.encryptionInfo.defaultIsProtected && track.encryptionInfo.defaultPerSampleIvSize === 0) {
              const constantIvSize = readU8(slice);
              if (constantIvSize > 16) {
                throw new Error("Invalid tenc box: IV size must not exceed 16 bytes.");
              }
              const constantIv = new Uint8Array(16);
              constantIv.set(readBytes(slice, constantIvSize), 0);
              track.encryptionInfo.defaultConstantIv = constantIv;
            }
          }
          ;
          break;
        case "avcC":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            if (boxInfo.contentSize === 0) {
              break;
            }
            track.info.codecDescription = readBytes(slice, boxInfo.contentSize);
            const sps = deserializeAvcDecoderConfigurationRecord(track.info.codecDescription)?.sequenceParameterSets[0];
            const spsInfo = sps && parseAvcSps(sps);
            if (spsInfo) {
              applySpsPixelAspectRatio(track, spsInfo.pixelAspectRatio);
            }
          }
          ;
          break;
        case "hvcC":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            if (boxInfo.contentSize === 0) {
              break;
            }
            track.info.codecDescription = readBytes(slice, boxInfo.contentSize);
            const sps = deserializeHevcDecoderConfigurationRecord(track.info.codecDescription)?.arrays.find((x) => x.nalUnitType === HevcNalUnitType.SPS_NUT)?.nalUnits[0];
            const spsInfo = sps && parseHevcSps(sps);
            if (spsInfo) {
              applySpsPixelAspectRatio(track, spsInfo.pixelAspectRatio);
            }
          }
          ;
          break;
        case "vpcC":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            slice.skip(4);
            const profile = readU8(slice);
            const level = readU8(slice);
            const thirdByte = readU8(slice);
            const bitDepth = thirdByte >> 4;
            const chromaSubsampling = thirdByte >> 1 & 7;
            const videoFullRangeFlag = thirdByte & 1;
            const colourPrimaries = readU8(slice);
            const transferCharacteristics = readU8(slice);
            const matrixCoefficients = readU8(slice);
            track.info.vp9CodecInfo = {
              profile,
              level,
              bitDepth,
              chromaSubsampling,
              videoFullRangeFlag,
              colourPrimaries,
              transferCharacteristics,
              matrixCoefficients
            };
          }
          ;
          break;
        case "av1C":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            slice.skip(1);
            const secondByte = readU8(slice);
            const profile = secondByte >> 5;
            const level = secondByte & 31;
            const thirdByte = readU8(slice);
            const tier = thirdByte >> 7;
            const highBitDepth = thirdByte >> 6 & 1;
            const twelveBit = thirdByte >> 5 & 1;
            const monochrome = thirdByte >> 4 & 1;
            const chromaSubsamplingX = thirdByte >> 3 & 1;
            const chromaSubsamplingY = thirdByte >> 2 & 1;
            const chromaSamplePosition = thirdByte & 3;
            const bitDepth = profile === 2 && highBitDepth ? twelveBit ? 12 : 10 : highBitDepth ? 10 : 8;
            slice.skip(1);
            const configObus = readBytes(slice, boxInfo.contentSize - 4);
            const configObuInfo = extractAv1CodecInfoFromPacket(configObus);
            track.info.av1CodecInfo = {
              profile,
              level,
              tier,
              bitDepth,
              monochrome,
              chromaSubsamplingX,
              chromaSubsamplingY,
              chromaSamplePosition,
              videoFullRangeFlag: configObuInfo?.videoFullRangeFlag ?? 0,
              colourPrimaries: configObuInfo?.colourPrimaries ?? 2,
              transferCharacteristics: configObuInfo?.transferCharacteristics ?? 2,
              matrixCoefficients: configObuInfo?.matrixCoefficients ?? 2
            };
          }
          ;
          break;
        case "colr":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            const colourType = readAscii(slice, 4);
            if (colourType !== "nclx" && colourType !== "nclc") {
              break;
            }
            const colourPrimaries = readU16Be(slice);
            const transferCharacteristics = readU16Be(slice);
            const matrixCoefficients = readU16Be(slice);
            let fullRange = void 0;
            if (colourType === "nclx") {
              fullRange = Boolean(readU8(slice) & 128);
            }
            track.info.colorSpace = {
              primaries: COLOR_PRIMARIES_MAP_INVERSE[colourPrimaries],
              transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[transferCharacteristics],
              matrix: MATRIX_COEFFICIENTS_MAP_INVERSE[matrixCoefficients],
              fullRange
            };
          }
          ;
          break;
        case "pasp":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "video") {
              break;
            }
            const num = readU32Be(slice);
            const den = readU32Be(slice);
            if (num > 0 && den > 0) {
              track.info.squarePixelWidth = track.info.width;
              track.info.squarePixelHeight = track.info.height;
              if (num > den) {
                track.info.squarePixelWidth = Math.round(track.info.width * num / den);
              } else {
                track.info.squarePixelHeight = Math.round(track.info.height * den / num);
              }
            }
          }
          ;
          break;
        case "btrt":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            slice.skip(4);
            const maxBitrate = readU32Be(slice);
            const avgBitrate = readU32Be(slice);
            track.maxBitrate = maxBitrate > 0 ? maxBitrate : null;
            track.avgBitrate = avgBitrate > 0 ? avgBitrate : null;
          }
          ;
          break;
        case "wave":
          {
            this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
          }
          ;
          break;
        case "esds":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            slice.skip(4);
            const { objectTypeIndication, decoderSpecificInfo } = readEsDescriptor(slice);
            if (objectTypeIndication === 64 || objectTypeIndication === 103) {
              track.info.codec = "aac";
              track.info.aacCodecInfo = {
                isMpeg2: objectTypeIndication === 103,
                objectType: null
              };
            } else if (objectTypeIndication === 105 || objectTypeIndication === 107) {
              track.info.codec = "mp3";
            } else if (objectTypeIndication === 221) {
              track.info.codec = "vorbis";
            } else if (objectTypeIndication === 169) {
              track.info.codec = "dts";
            } else {
              Logging._warn(`Unsupported audio codec (objectTypeIndication ${objectTypeIndication}) - discarding track.`);
            }
            if (decoderSpecificInfo) {
              track.info.codecDescription = decoderSpecificInfo;
              if (track.info.codec === "aac") {
                const audioSpecificConfig = parseAacAudioSpecificConfig(track.info.codecDescription);
                if (audioSpecificConfig.outputNumberOfChannels !== null) {
                  track.info.numberOfChannels = audioSpecificConfig.outputNumberOfChannels;
                }
                if (audioSpecificConfig.outputSampleRate !== null) {
                  track.info.sampleRate = audioSpecificConfig.outputSampleRate;
                }
              }
            }
          }
          ;
          break;
        case "enda":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            track.info.pcmLittleEndian = !!(readU16Be(slice) & 255);
          }
          ;
          break;
        case "pcmC":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            slice.skip(1 + 3);
            const formatFlags = readU8(slice);
            track.info.pcmLittleEndian = Boolean(formatFlags & 1);
            track.info.pcmSampleSize = readU8(slice);
          }
          ;
          break;
        case "srat":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            slice.skip(4);
            track.info.sampleRate = readU32Be(slice);
          }
          ;
          break;
        case "dOps":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            slice.skip(1);
            const outputChannelCount = readU8(slice);
            const preSkip = readU16Be(slice);
            const inputSampleRate = readU32Be(slice);
            const outputGain = readI16Be(slice);
            const channelMappingFamily = readU8(slice);
            const channelMappingTable = channelMappingFamily !== 0 ? readBytes(slice, boxInfo.contentSize - 11) : new Uint8Array(0);
            const description = new Uint8Array(8 + 1 + 1 + 2 + 4 + 2 + 1 + channelMappingTable.byteLength);
            const view2 = new DataView(description.buffer);
            view2.setUint32(0, 1332770163, false);
            view2.setUint32(4, 1214603620, false);
            view2.setUint8(8, 1);
            view2.setUint8(9, outputChannelCount);
            view2.setUint16(10, preSkip, true);
            view2.setUint32(12, inputSampleRate, true);
            view2.setInt16(16, outputGain, true);
            view2.setUint8(18, channelMappingFamily);
            description.set(channelMappingTable, 19);
            track.info.codecDescription = description;
            track.info.numberOfChannels = outputChannelCount;
          }
          ;
          break;
        case "dfLa":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            slice.skip(4);
            const BLOCK_TYPE_MASK = 127;
            const LAST_METADATA_BLOCK_FLAG_MASK = 128;
            const startPos2 = slice.filePos;
            while (slice.filePos < boxEndPos) {
              const flagAndType = readU8(slice);
              const metadataBlockLength = readU24Be(slice);
              const type = flagAndType & BLOCK_TYPE_MASK;
              if (type === FlacBlockType.STREAMINFO) {
                slice.skip(10);
                const word = readU32Be(slice);
                const sampleRate = word >>> 12;
                const numberOfChannels = (word >> 9 & 7) + 1;
                track.info.sampleRate = sampleRate;
                track.info.numberOfChannels = numberOfChannels;
                slice.skip(20);
              } else {
                slice.skip(metadataBlockLength);
              }
              if (flagAndType & LAST_METADATA_BLOCK_FLAG_MASK) {
                break;
              }
            }
            const endPos = slice.filePos;
            slice.filePos = startPos2;
            const bytes2 = readBytes(slice, endPos - startPos2);
            const description = new Uint8Array(4 + bytes2.byteLength);
            const view2 = new DataView(description.buffer);
            view2.setUint32(0, 1716281667, false);
            description.set(bytes2, 4);
            track.info.codecDescription = description;
          }
          ;
          break;
        case "dac3":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            const bytes2 = readBytes(slice, 3);
            const bitstream = new Bitstream(bytes2);
            const fscod = bitstream.readBits(2);
            bitstream.skipBits(5 + 3);
            const acmod = bitstream.readBits(3);
            const lfeon = bitstream.readBits(1);
            if (fscod < 3) {
              track.info.sampleRate = AC3_SAMPLE_RATES[fscod];
            }
            track.info.numberOfChannels = AC3_ACMOD_CHANNEL_COUNTS[acmod] + lfeon;
          }
          ;
          break;
        case "dec3":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            const bytes2 = readBytes(slice, boxInfo.contentSize);
            const config = parseEac3Config(bytes2);
            if (!config) {
              Logging._warn("Invalid dec3 box contents, ignoring.");
              break;
            }
            const sampleRate = getEac3SampleRate(config);
            if (sampleRate !== null) {
              track.info.sampleRate = sampleRate;
            }
            track.info.numberOfChannels = getEac3ChannelCount(config);
          }
          ;
          break;
        case "ddts":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            const bytes2 = readBytes(slice, Math.min(boxInfo.contentSize, DTS_SPECIFIC_BOX_SIZE));
            const config = parseDtsSpecificBox(bytes2);
            if (!config) {
              Logging._warn("Invalid ddts box contents, ignoring.");
              break;
            }
            track.info.sampleRate = config.sampleRate;
            if (config.numberOfChannels !== null) {
              track.info.numberOfChannels = config.numberOfChannels;
            }
          }
          ;
          break;
        case "dmlp":
          {
            const track = this.currentTrack;
            if (!track || track.info?.type !== "audio") {
              break;
            }
            const formatInfo = readU32Be(slice);
            const rateBits = formatInfo >>> 28;
            if (rateBits === 15) {
              Logging._warn("Invalid dmlp box contents, ignoring.");
              break;
            }
            track.info.sampleRate = (rateBits & 8 ? 44100 : 48e3) << (rateBits & 7);
            const sixChannelAssignment = formatInfo >>> 15 & 31;
            const eightChannelAssignment = formatInfo & 8191;
            const channelAssignment = eightChannelAssignment || sixChannelAssignment;
            let numberOfChannels = 0;
            for (let i = 0; i < TRUEHD_CHANNEL_ASSIGNMENT_COUNTS.length; i++) {
              if (channelAssignment & 1 << i) {
                numberOfChannels += TRUEHD_CHANNEL_ASSIGNMENT_COUNTS[i];
              }
            }
            track.info.numberOfChannels = numberOfChannels;
          }
          ;
          break;
        case "stts":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            const entryCount = readU32Be(slice);
            let currentIndex = 0;
            let currentTimestamp = 0;
            for (let i = 0; i < entryCount; i++) {
              const sampleCount = readU32Be(slice);
              const sampleDelta = readU32Be(slice);
              track.sampleTable.sampleTimingEntries.push({
                startIndex: currentIndex,
                startDecodeTimestamp: currentTimestamp,
                count: sampleCount,
                delta: sampleDelta
              });
              currentIndex += sampleCount;
              currentTimestamp += sampleCount * sampleDelta;
            }
          }
          ;
          break;
        case "ctts":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(1 + 3);
            const entryCount = readU32Be(slice);
            let sampleIndex = 0;
            for (let i = 0; i < entryCount; i++) {
              const sampleCount = readU32Be(slice);
              const sampleOffset = readI32Be(slice);
              track.sampleTable.sampleCompositionTimeOffsets.push({
                startIndex: sampleIndex,
                count: sampleCount,
                offset: sampleOffset,
                startTimestamp: -1,
                lastTimestamp: -1,
                maxLastTimestamp: -1
              });
              sampleIndex += sampleCount;
            }
          }
          ;
          break;
        case "stsz":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            const sampleSize = readU32Be(slice);
            const sampleCount = readU32Be(slice);
            if (sampleSize === 0) {
              for (let i = 0; i < sampleCount; i++) {
                const sampleSize2 = readU32Be(slice);
                track.sampleTable.sampleSizes.push(sampleSize2);
              }
            } else {
              track.sampleTable.sampleSizes.push(sampleSize);
            }
            track.sampleTable.sampleCount = sampleCount;
          }
          ;
          break;
        case "stz2":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            slice.skip(3);
            const fieldSize = readU8(slice);
            const sampleCount = readU32Be(slice);
            if (fieldSize !== 4 && fieldSize !== 8 && fieldSize !== 16) {
              throw new Error(`Invalid stz2 box: unsupported field size ${fieldSize}.`);
            }
            const bytes2 = readBytes(slice, Math.ceil(sampleCount * fieldSize / 8));
            const bitstream = new Bitstream(bytes2);
            for (let i = 0; i < sampleCount; i++) {
              const sampleSize = bitstream.readBits(fieldSize);
              track.sampleTable.sampleSizes.push(sampleSize);
            }
            track.sampleTable.sampleCount = sampleCount;
          }
          ;
          break;
        case "stss":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            track.sampleTable.keySampleIndices = [];
            const entryCount = readU32Be(slice);
            for (let i = 0; i < entryCount; i++) {
              const sampleIndex = readU32Be(slice) - 1;
              track.sampleTable.keySampleIndices.push(sampleIndex);
            }
            track.sampleTable.keySampleIndices.sort((a, b) => a - b);
            if (track.sampleTable.keySampleIndices[0] !== 0) {
              track.sampleTable.keySampleIndices.unshift(0);
            }
          }
          ;
          break;
        case "stsc":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            const entryCount = readU32Be(slice);
            let skippedEntryCount = 0;
            for (let i = 0; i < entryCount; i++) {
              const startChunkIndex = readU32Be(slice) - 1;
              const samplesPerChunk = readU32Be(slice);
              const sampleDescriptionIndex = readU32Be(slice);
              const lastEntry = last(track.sampleTable.sampleToChunk);
              if (lastEntry && startChunkIndex <= lastEntry.startChunkIndex) {
                skippedEntryCount++;
                continue;
              }
              track.sampleTable.sampleToChunk.push({
                startSampleIndex: -1,
                startChunkIndex,
                samplesPerChunk,
                sampleDescriptionIndex
              });
            }
            if (skippedEntryCount > 0) {
              Logging._warn(`Skipped ${skippedEntryCount} invalid stsc entries whose chunk indices weren't strictly increasing.`);
            }
            let startSampleIndex = 0;
            for (let i = 0; i < track.sampleTable.sampleToChunk.length; i++) {
              track.sampleTable.sampleToChunk[i].startSampleIndex = startSampleIndex;
              if (i < track.sampleTable.sampleToChunk.length - 1) {
                const nextChunk = track.sampleTable.sampleToChunk[i + 1];
                const chunkCount = nextChunk.startChunkIndex - track.sampleTable.sampleToChunk[i].startChunkIndex;
                startSampleIndex += chunkCount * track.sampleTable.sampleToChunk[i].samplesPerChunk;
              }
            }
          }
          ;
          break;
        case "stco":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            const entryCount = readU32Be(slice);
            for (let i = 0; i < entryCount; i++) {
              const chunkOffset = readU32Be(slice);
              track.sampleTable.chunkOffsets.push(chunkOffset);
            }
          }
          ;
          break;
        case "co64":
          {
            const track = this.currentTrack;
            if (!track) {
              break;
            }
            if (!track.sampleTable) {
              break;
            }
            slice.skip(4);
            const entryCount = readU32Be(slice);
            for (let i = 0; i < entryCount; i++) {
              const chunkOffset = readU64Be(slice);
              track.sampleTable.chunkOffsets.push(chunkOffset);
            }
          }
          ;
          break;
        case "mvex":
          {
            this.isFragmented = true;
            this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
          }
          ;
          break;
        case "mehd":
          {
            const version = readU8(slice);
            slice.skip(3);
            const fragmentDuration = version === 1 ? readU64Be(slice) : readU32Be(slice);
            this.movieDurationInTimescale = fragmentDuration;
          }
          ;
          break;
        case "trex":
          {
            slice.skip(4);
            const trackId = readU32Be(slice);
            const defaultSampleDescriptionIndex = readU32Be(slice);
            const defaultSampleDuration = readU32Be(slice);
            const defaultSampleSize = readU32Be(slice);
            const defaultSampleFlags = readU32Be(slice);
            this.fragmentTrackDefaults.set(trackId, {
              trackId,
              defaultSampleDescriptionIndex,
              defaultSampleDuration,
              defaultSampleSize,
              defaultSampleFlags
            });
          }
          ;
          break;
        case "tfra":
          {
            const version = readU8(slice);
            slice.skip(3);
            const trackId = readU32Be(slice);
            const track = this.idToTrack.get(trackId);
            if (!track) {
              break;
            }
            const word = readU32Be(slice);
            const lengthSizeOfTrafNum = (word & 48) >> 4;
            const lengthSizeOfTrunNum = (word & 12) >> 2;
            const lengthSizeOfSampleNum = word & 3;
            const functions = [readU8, readU16Be, readU24Be, readU32Be];
            const readTrafNum = functions[lengthSizeOfTrafNum];
            const readTrunNum = functions[lengthSizeOfTrunNum];
            const readSampleNum = functions[lengthSizeOfSampleNum];
            const numberOfEntries = readU32Be(slice);
            for (let i = 0; i < numberOfEntries; i++) {
              const time = version === 1 ? readU64Be(slice) : readU32Be(slice);
              const moofOffset = version === 1 ? readU64Be(slice) : readU32Be(slice);
              readTrafNum(slice);
              const trunNumber = readTrunNum(slice);
              const sampleNumber = readSampleNum(slice);
              if (trunNumber >= 1 && sampleNumber >= 1) {
                track.fragmentLookupTable.push({
                  timestamp: time,
                  moofOffset,
                  trunNumber,
                  sampleNumber
                });
              } else {
              }
            }
          }
          ;
          break;
        case "moof":
          {
            if (this.currentFragment) {
              break;
            }
            this.currentFragment = {
              moofOffset: startPos,
              moofSize: boxInfo.totalSize,
              implicitBaseDataOffset: startPos,
              trackData: /* @__PURE__ */ new Map(),
              psshBoxes: [],
              sampleCount: 0
            };
            try {
              this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            } catch (error) {
              this.currentFragment = null;
              throw error;
            } finally {
              this.currentTrack = null;
              this.currentFragmentTrackState = null;
            }
          }
          ;
          break;
        case "traf":
          {
            if (!this.currentFragment || this.isReadingTraf) {
              break;
            }
            this.isReadingTraf = true;
            try {
              this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            } finally {
              this.isReadingTraf = false;
            }
            const fragmentTrackState = this.currentFragmentTrackState;
            this.currentFragmentTrackState = null;
            if (this.currentTrack) {
              assert(fragmentTrackState);
              const trackData = this.currentFragment.trackData.get(this.currentTrack.id);
              cond: if (trackData) {
                if (trackData.samples.length === 0) {
                  this.currentFragment.trackData.delete(this.currentTrack.id);
                  break cond;
                }
                trackData.presentationTimestamps = trackData.samples.map((x, i) => ({ presentationTimestamp: x.presentationTimestamp, sampleIndex: i })).sort((a, b) => a.presentationTimestamp - b.presentationTimestamp);
                for (let i = 0; i < trackData.presentationTimestamps.length; i++) {
                  const currentEntry = trackData.presentationTimestamps[i];
                  const currentSample = trackData.samples[currentEntry.sampleIndex];
                  if (trackData.firstKeyFrameTimestamp === null && currentSample.isKeyFrame) {
                    trackData.firstKeyFrameTimestamp = currentSample.presentationTimestamp;
                  }
                  if (i < trackData.presentationTimestamps.length - 1) {
                    const nextEntry = trackData.presentationTimestamps[i + 1];
                    const duration = nextEntry.presentationTimestamp - currentEntry.presentationTimestamp;
                    currentSample.duration = duration;
                  }
                }
                const firstSample = trackData.samples[trackData.presentationTimestamps[0].sampleIndex];
                const lastSample = trackData.samples[last(trackData.presentationTimestamps).sampleIndex];
                trackData.startTimestamp = firstSample.presentationTimestamp;
                trackData.endTimestamp = lastSample.presentationTimestamp + lastSample.duration;
                trackData.endDecodeTimestamp = fragmentTrackState.currentTimestamp;
                if (fragmentTrackState.startTimestamp !== null) {
                  offsetFragmentTrackDataByTimestamp(trackData, fragmentTrackState.startTimestamp);
                  trackData.startTimestampIsFinal = true;
                }
                if (fragmentTrackState.encryptionAuxInfo && !trackData.samples[0].encryption) {
                  trackData.encryptionAuxInfo = fragmentTrackState.encryptionAuxInfo;
                }
              }
              this.currentTrack = null;
            }
          }
          ;
          break;
        case "pssh":
          {
            if (this.input._formatOptions.isobmff?._suppressPsshParsing) {
              break;
            }
            const psshBox = parsePsshBoxContents(readBytes(slice, boxInfo.contentSize));
            if (this.currentFragment) {
              this.currentFragment.psshBoxes.push(psshBox);
            } else if (!this.currentTrack) {
              this.psshBoxes.push(psshBox);
            }
          }
          ;
          break;
        case "tfhd":
          {
            if (!this.currentFragment || !this.isReadingTraf || this.currentFragmentTrackState) {
              break;
            }
            slice.skip(1);
            const flags = readU24Be(slice);
            const baseDataOffsetPresent = Boolean(flags & 1);
            const sampleDescriptionIndexPresent = Boolean(flags & 2);
            const defaultSampleDurationPresent = Boolean(flags & 8);
            const defaultSampleSizePresent = Boolean(flags & 16);
            const defaultSampleFlagsPresent = Boolean(flags & 32);
            const durationIsEmpty = Boolean(flags & 65536);
            const defaultBaseIsMoof = Boolean(flags & 131072);
            const trackId = readU32Be(slice);
            const defaults = this.fragmentTrackDefaults.get(trackId);
            const fragmentTrackState = {
              baseDataOffset: this.currentFragment.implicitBaseDataOffset,
              sampleDescriptionIndex: defaults?.defaultSampleDescriptionIndex ?? null,
              defaultSampleDuration: defaults?.defaultSampleDuration ?? null,
              defaultSampleSize: defaults?.defaultSampleSize ?? null,
              defaultSampleFlags: defaults?.defaultSampleFlags ?? null,
              startTimestamp: null,
              encryptionAuxInfo: null,
              currentOffset: null,
              currentTimestamp: 0
            };
            this.currentFragmentTrackState = fragmentTrackState;
            if (baseDataOffsetPresent) {
              fragmentTrackState.baseDataOffset = readU64Be(slice);
            } else if (defaultBaseIsMoof) {
              fragmentTrackState.baseDataOffset = this.currentFragment.moofOffset;
            }
            if (sampleDescriptionIndexPresent) {
              fragmentTrackState.sampleDescriptionIndex = readU32Be(slice);
            }
            if (defaultSampleDurationPresent) {
              fragmentTrackState.defaultSampleDuration = readU32Be(slice);
            }
            if (defaultSampleSizePresent) {
              fragmentTrackState.defaultSampleSize = readU32Be(slice);
            }
            if (defaultSampleFlagsPresent) {
              fragmentTrackState.defaultSampleFlags = readU32Be(slice);
            }
            if (durationIsEmpty) {
              fragmentTrackState.defaultSampleDuration = 0;
            }
            const track = this.idToTrack.get(trackId);
            if (!track) {
              break;
            }
            if (this.currentFragment.trackData.has(trackId)) {
              Logging._warn(`Multiple traf boxes for track ${trackId} in the same moof box; ignoring the samples of all but the first.`);
              break;
            }
            this.currentTrack = track;
          }
          ;
          break;
        case "tfdt":
          {
            if (!this.currentFragmentTrackState) {
              break;
            }
            const version = readU8(slice);
            slice.skip(3);
            const baseMediaDecodeTime = version === 0 ? readU32Be(slice) : readU64Be(slice);
            this.currentFragmentTrackState.startTimestamp = baseMediaDecodeTime;
          }
          ;
          break;
        case "trun":
          {
            const fragmentTrackState = this.currentFragmentTrackState;
            if (!fragmentTrackState || !this.currentFragment) {
              break;
            }
            const track = this.currentTrack;
            slice.skip(1);
            const flags = readU24Be(slice);
            const dataOffsetPresent = Boolean(flags & 1);
            const firstSampleFlagsPresent = Boolean(flags & 4);
            const sampleDurationPresent = Boolean(flags & 256);
            const sampleSizePresent = Boolean(flags & 512);
            const sampleFlagsPresent = Boolean(flags & 1024);
            const sampleCompositionTimeOffsetsPresent = Boolean(flags & 2048);
            const sampleCount = readU32Be(slice);
            const { defaultSampleDuration, defaultSampleSize, defaultSampleFlags } = fragmentTrackState;
            if (sampleCount > 0 && (!sampleDurationPresent && defaultSampleDuration === null || !sampleSizePresent && defaultSampleSize === null || !sampleFlagsPresent && defaultSampleFlags === null)) {
              throw new Error("Invalid trun box: sample values are missing and there are no defaults.");
            }
            this.currentFragment.sampleCount += sampleCount;
            if (this.currentFragment.sampleCount > 2 ** 20) {
              throw new Error("Too many (> 2^20) samples in fragment.");
            }
            let dataOffset = null;
            if (dataOffsetPresent) {
              dataOffset = readI32Be(slice);
            }
            let firstSampleFlags = null;
            if (firstSampleFlagsPresent) {
              firstSampleFlags = readU32Be(slice);
            }
            let currentOffset = dataOffset !== null ? fragmentTrackState.baseDataOffset + dataOffset : fragmentTrackState.currentOffset ?? fragmentTrackState.baseDataOffset;
            let trackData = null;
            if (track) {
              trackData = this.currentFragment.trackData.get(track.id) ?? null;
              if (!trackData) {
                trackData = {
                  track,
                  startTimestamp: 0,
                  endTimestamp: 0,
                  endDecodeTimestamp: 0,
                  firstKeyFrameTimestamp: null,
                  samples: [],
                  presentationTimestamps: [],
                  startTimestampIsFinal: false,
                  trunSampleCounts: [],
                  encryptionAuxInfo: null
                };
                this.currentFragment.trackData.set(track.id, trackData);
              }
              trackData.trunSampleCounts.push(sampleCount);
            }
            for (let i = 0; i < sampleCount; i++) {
              let sampleDuration;
              if (sampleDurationPresent) {
                sampleDuration = readU32Be(slice);
              } else {
                sampleDuration = defaultSampleDuration;
              }
              let sampleSize;
              if (sampleSizePresent) {
                sampleSize = readU32Be(slice);
              } else {
                sampleSize = defaultSampleSize;
              }
              let sampleFlags;
              if (sampleFlagsPresent) {
                sampleFlags = readU32Be(slice);
              } else {
                sampleFlags = defaultSampleFlags;
              }
              if (i === 0 && firstSampleFlags !== null) {
                sampleFlags = firstSampleFlags;
              }
              let sampleCompositionTimeOffset = 0;
              if (sampleCompositionTimeOffsetsPresent) {
                sampleCompositionTimeOffset = readI32Be(slice);
              }
              trackData?.samples.push({
                presentationTimestamp: fragmentTrackState.currentTimestamp + sampleCompositionTimeOffset,
                duration: sampleDuration,
                byteOffset: currentOffset,
                byteSize: sampleSize,
                isKeyFrame: !(sampleFlags & 65536),
                encryption: null
              });
              currentOffset += sampleSize;
              fragmentTrackState.currentTimestamp += sampleDuration;
            }
            fragmentTrackState.currentOffset = currentOffset;
            this.currentFragment.implicitBaseDataOffset = currentOffset;
          }
          ;
          break;
        case "saiz":
          {
            const track = this.currentTrack;
            if (!track || !track.encryptionInfo) {
              break;
            }
            slice.skip(1);
            const flags = readU24Be(slice);
            if (flags & 1) {
              const auxInfoType = readAscii(slice, 4);
              const auxInfoTypeParam = readU32Be(slice);
              if (auxInfoType !== track.encryptionInfo.scheme || auxInfoTypeParam !== 0) {
                break;
              }
            }
            const defaultSampleInfoSize = readU8(slice);
            const sampleCount = readU32Be(slice);
            let sampleSizes = null;
            if (defaultSampleInfoSize === 0 && sampleCount > 0) {
              sampleSizes = readBytes(slice, sampleCount);
            }
            const aux = getOrCreateEncryptionAuxInfo(track, this.currentFragmentTrackState);
            aux.defaultSampleInfoSize = defaultSampleInfoSize;
            aux.sampleSizes = sampleSizes;
            aux.sampleCount = sampleCount;
          }
          ;
          break;
        case "saio":
          {
            const track = this.currentTrack;
            if (!track || !track.encryptionInfo) {
              break;
            }
            const version = readU8(slice);
            const flags = readU24Be(slice);
            if (flags & 1) {
              const auxInfoType = readAscii(slice, 4);
              const auxInfoTypeParam = readU32Be(slice);
              if (auxInfoType !== track.encryptionInfo.scheme || auxInfoTypeParam !== 0) {
                break;
              }
            }
            const entryCount = readU32Be(slice);
            if (entryCount === 0) {
              break;
            }
            if (entryCount > 1) {
              Logging._warn("Multiple saio entries are not supported; using the first offset only.");
            }
            let offset = version === 0 ? readU32Be(slice) : Number(readU64Be(slice));
            if (this.currentFragment) {
              assert(this.currentFragmentTrackState);
              offset += this.currentFragmentTrackState.baseDataOffset;
            }
            const aux = getOrCreateEncryptionAuxInfo(track, this.currentFragmentTrackState);
            aux.offset = offset;
          }
          ;
          break;
        case "senc":
          {
            const track = this.currentTrack;
            if (!track || !track.encryptionInfo) {
              break;
            }
            const trackData = this.currentFragment?.trackData.get(track.id);
            if (!trackData) {
              break;
            }
            slice.skip(1);
            const flags = readU24Be(slice);
            const useSubsamples = Boolean(flags & 2);
            const sampleCount = readU32Be(slice);
            const ivSize = track.encryptionInfo.defaultPerSampleIvSize;
            if (ivSize === null) {
              throw new Error("Invalid file: encrypted track is missing its tenc box.");
            }
            for (let i = 0; i < Math.min(sampleCount, trackData.samples.length); i++) {
              const iv = new Uint8Array(16);
              if (ivSize > 0) {
                iv.set(readBytes(slice, ivSize), 0);
              } else if (track.encryptionInfo.defaultConstantIv) {
                iv.set(track.encryptionInfo.defaultConstantIv, 0);
              } else {
                throw new Error("Invalid file: encrypted sample has no IV.");
              }
              let subsamples = null;
              if (useSubsamples) {
                const subsampleCount = readU16Be(slice);
                subsamples = [];
                for (let j = 0; j < subsampleCount; j++) {
                  const clearLen = readU16Be(slice);
                  const protectedLen = readU32Be(slice);
                  subsamples.push({ clearLen, protectedLen });
                }
              }
              const sample = trackData.samples[i];
              sample.encryption = { iv, subsamples };
            }
          }
          ;
          break;
        // Metadata section
        // https://exiftool.org/TagNames/QuickTime.html
        // https://mp4workshop.com/about
        case "udta":
          {
            const iterator = this.iterateContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            for (const { boxInfo: boxInfo2, slice: slice2 } of iterator) {
              if (boxInfo2.name !== "meta" && !this.currentTrack) {
                const startPos2 = slice2.filePos;
                this.metadataTags.raw ??= {};
                if (boxInfo2.name[0] === "©") {
                  this.metadataTags.raw[boxInfo2.name] ??= readMetadataStringShort(slice2);
                } else {
                  this.metadataTags.raw[boxInfo2.name] ??= readBytes(slice2, boxInfo2.contentSize);
                }
                slice2.filePos = startPos2;
              }
              switch (boxInfo2.name) {
                case "meta":
                  {
                    slice2.skip(-boxInfo2.headerSize);
                    this.traverseBox(slice2);
                  }
                  ;
                  break;
                case "©nam":
                  {
                    if (this.currentTrack) {
                      this.currentTrack.name = readMetadataStringShort(slice2);
                    } else {
                      this.metadataTags.title ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "name":
                  {
                    if (this.currentTrack) {
                      this.currentTrack.name = textDecoder.decode(readBytes(slice2, boxInfo2.contentSize));
                    } else {
                      this.metadataTags.title ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©des":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.description ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©ART":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.artist ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©alb":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.album ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "albr":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.albumArtist ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©gen":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.genre ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©day":
                  {
                    if (!this.currentTrack) {
                      const date = parseIsoSuffix(readMetadataStringShort(slice2));
                      if (date) {
                        this.metadataTags.date ??= date;
                      }
                    }
                  }
                  ;
                  break;
                case "©cmt":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.comment ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
                case "©lyr":
                  {
                    if (!this.currentTrack) {
                      this.metadataTags.lyrics ??= readMetadataStringShort(slice2);
                    }
                  }
                  ;
                  break;
              }
            }
          }
          ;
          break;
        case "meta":
          {
            if (this.currentTrack) {
              break;
            }
            const word = readU32Be(slice);
            const isQuickTime = word !== 0;
            this.currentMetadataKeys = /* @__PURE__ */ new Map();
            if (isQuickTime) {
              this.readContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            } else {
              this.readContiguousBoxes(slice.slice(contentStartPos + 4, boxInfo.contentSize - 4));
            }
            this.currentMetadataKeys = null;
          }
          ;
          break;
        case "keys":
          {
            if (!this.currentMetadataKeys) {
              break;
            }
            slice.skip(4);
            const entryCount = readU32Be(slice);
            for (let i = 0; i < entryCount; i++) {
              const keySize = readU32Be(slice);
              if (keySize < 8) {
                throw new Error("Invalid keys box: key size must be at least 8.");
              }
              slice.skip(4);
              const keyName = textDecoder.decode(readBytes(slice, keySize - 8));
              this.currentMetadataKeys.set(i + 1, keyName);
            }
          }
          ;
          break;
        case "ilst":
          {
            if (!this.currentMetadataKeys) {
              break;
            }
            const iterator = this.iterateContiguousBoxes(slice.slice(contentStartPos, boxInfo.contentSize));
            for (const { boxInfo: boxInfo2, slice: slice2 } of iterator) {
              let metadataKey = boxInfo2.name;
              const nameAsNumber = (metadataKey.charCodeAt(0) << 24) + (metadataKey.charCodeAt(1) << 16) + (metadataKey.charCodeAt(2) << 8) + metadataKey.charCodeAt(3);
              if (this.currentMetadataKeys.has(nameAsNumber)) {
                metadataKey = this.currentMetadataKeys.get(nameAsNumber);
              }
              let data = null;
              if (metadataKey === "----") {
                let name = null;
                const freeformSlice = slice2.slice(slice2.filePos, boxInfo2.contentSize);
                const childIterator = this.iterateContiguousBoxes(freeformSlice);
                for (const { boxInfo: childBoxInfo, slice: childSlice } of childIterator) {
                  if (childBoxInfo.name === "name" && name === null) {
                    if (childBoxInfo.contentSize < 4) {
                      throw new Error("Invalid 'name' box: too small.");
                    }
                    childSlice.skip(4);
                    name = textDecoder.decode(readBytes(childSlice, childBoxInfo.contentSize - 4));
                  } else if (childBoxInfo.name === "data" && data === null) {
                    childSlice.filePos -= childBoxInfo.headerSize;
                    data = readDataBox(childSlice);
                  }
                }
                if (name === null) {
                  continue;
                }
                metadataKey = name;
              } else {
                data = readDataBox(slice2);
              }
              this.metadataTags.raw ??= {};
              this.metadataTags.raw[metadataKey] ??= data;
              switch (metadataKey) {
                case "©nam":
                case "titl":
                case "com.apple.quicktime.title":
                case "title":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.title ??= data;
                    }
                  }
                  ;
                  break;
                case "©des":
                case "desc":
                case "dscp":
                case "com.apple.quicktime.description":
                case "description":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.description ??= data;
                    }
                  }
                  ;
                  break;
                case "©ART":
                case "com.apple.quicktime.artist":
                case "artist":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.artist ??= data;
                    }
                  }
                  ;
                  break;
                case "©alb":
                case "albm":
                case "com.apple.quicktime.album":
                case "album":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.album ??= data;
                    }
                  }
                  ;
                  break;
                case "aART":
                case "album_artist":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.albumArtist ??= data;
                    }
                  }
                  ;
                  break;
                case "©cmt":
                case "com.apple.quicktime.comment":
                case "comment":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.comment ??= data;
                    }
                  }
                  ;
                  break;
                case "©gen":
                case "gnre":
                case "com.apple.quicktime.genre":
                case "genre":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.genre ??= data;
                    }
                  }
                  ;
                  break;
                case "©lyr":
                case "lyrics":
                  {
                    if (typeof data === "string") {
                      this.metadataTags.lyrics ??= data;
                    }
                  }
                  ;
                  break;
                case "©day":
                case "rldt":
                case "com.apple.quicktime.creationdate":
                case "date":
                  {
                    if (typeof data === "string") {
                      const date = parseIsoSuffix(data);
                      if (date) {
                        this.metadataTags.date ??= date;
                      }
                    }
                  }
                  ;
                  break;
                case "tmpo":
                  {
                    if (data instanceof Uint8Array && data.length >= 2) {
                      const bpm = toDataView(data).getInt16(0, false);
                      if (bpm > 0) {
                        this.metadataTags.beatsPerMinute ??= bpm;
                      }
                    }
                  }
                  ;
                  break;
                case "covr":
                case "com.apple.quicktime.artwork":
                  {
                    if (data instanceof RichImageData) {
                      this.metadataTags.images ??= [];
                      this.metadataTags.images.push({
                        data: data.data,
                        kind: "coverFront",
                        mimeType: data.mimeType
                      });
                    } else if (data instanceof Uint8Array) {
                      this.metadataTags.images ??= [];
                      this.metadataTags.images.push({
                        data,
                        kind: "coverFront",
                        mimeType: "image/*"
                      });
                    }
                  }
                  ;
                  break;
                case "track":
                  {
                    if (typeof data === "string") {
                      const parts = data.split("/");
                      const trackNum = Number.parseInt(parts[0], 10);
                      const tracksTotal = parts[1] && Number.parseInt(parts[1], 10);
                      if (Number.isInteger(trackNum) && trackNum > 0) {
                        this.metadataTags.trackNumber ??= trackNum;
                      }
                      if (tracksTotal && Number.isInteger(tracksTotal) && tracksTotal > 0) {
                        this.metadataTags.tracksTotal ??= tracksTotal;
                      }
                    }
                  }
                  ;
                  break;
                case "trkn":
                  {
                    if (data instanceof Uint8Array && data.length >= 6) {
                      const view2 = toDataView(data);
                      const trackNumber = view2.getUint16(2, false);
                      const tracksTotal = view2.getUint16(4, false);
                      if (trackNumber > 0) {
                        this.metadataTags.trackNumber ??= trackNumber;
                      }
                      if (tracksTotal > 0) {
                        this.metadataTags.tracksTotal ??= tracksTotal;
                      }
                    }
                  }
                  ;
                  break;
                case "disc":
                case "disk":
                  {
                    if (data instanceof Uint8Array && data.length >= 6) {
                      const view2 = toDataView(data);
                      const discNumber = view2.getUint16(2, false);
                      const discNumberMax = view2.getUint16(4, false);
                      if (discNumber > 0) {
                        this.metadataTags.discNumber ??= discNumber;
                      }
                      if (discNumberMax > 0) {
                        this.metadataTags.discsTotal ??= discNumberMax;
                      }
                    }
                  }
                  ;
                  break;
              }
            }
          }
          ;
          break;
      }
      slice.filePos = boxEndPos;
      return true;
    }
  };
  var IsobmffTrackBacking = class {
    constructor(internalTrack) {
      this.internalTrack = internalTrack;
      this.packetToSampleIndex = /* @__PURE__ */ new WeakMap();
      this.packetToFragmentLocation = /* @__PURE__ */ new WeakMap();
      this.nextEac3Frames = /* @__PURE__ */ new WeakMap();
    }
    getNumber() {
      const demuxer = this.internalTrack.demuxer;
      const trackType = this.internalTrack.trackBacking.getType();
      let number = 0;
      for (const track of demuxer.tracks) {
        if (track.trackBacking.getType() === trackType) {
          number++;
        }
        if (track === this.internalTrack) {
          break;
        }
      }
      return number;
    }
    getCodec() {
      throw new Error("Not implemented on base class.");
    }
    getInternalCodecId() {
      return this.internalTrack.internalCodecId;
    }
    getName() {
      return this.internalTrack.name;
    }
    getLanguageCode() {
      return this.internalTrack.languageCode;
    }
    getTimeResolution() {
      return this.internalTrack.timescale;
    }
    isRelativeToUnixEpoch() {
      return false;
    }
    getUnixTimeForTimestamp() {
      return null;
    }
    getDisposition() {
      return this.internalTrack.disposition;
    }
    getPairingMask() {
      return 1n;
    }
    getBitrate() {
      return this.internalTrack.maxBitrate;
    }
    getAverageBitrate() {
      return this.internalTrack.avgBitrate;
    }
    async getDurationFromMetadata() {
      const track = this.internalTrack;
      if (track.durationInMediaTimescale <= 0) {
        return null;
      }
      if (track.demuxer.isFragmented && track.demuxer.getSampleTableForTrack(track).sampleCount > 0) {
        return null;
      }
      assert(track.trackBacking);
      const firstPacket = await track.trackBacking.getFirstPacket({ metadataOnly: true });
      return (firstPacket?.timestamp ?? 0) + track.durationInMediaTimescale / track.timescale;
    }
    async getLiveRefreshInterval() {
      return null;
    }
    async getFirstPacket(options) {
      const regularPacket = await this.fetchPacketForSampleIndex(0, options);
      if (regularPacket || !this.internalTrack.demuxer.isFragmented) {
        return regularPacket;
      }
      return this.fetchFirstFragmentedPacket(false, options);
    }
    mapTimestampIntoTimescale(timestamp) {
      return roundIfAlmostInteger(timestamp * this.internalTrack.timescale) + this.internalTrack.timestampOffset;
    }
    async getPacket(timestamp, options) {
      const timestampInTimescale = this.mapTimestampIntoTimescale(timestamp);
      const sampleTable = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack);
      const sampleIndex = getSampleIndexForTimestamp(sampleTable, timestampInTimescale);
      const regularPacket = await this.fetchPacketForSampleIndex(sampleIndex, options, timestampInTimescale);
      if (!this.internalTrack.demuxer.isFragmented) {
        return regularPacket;
      }
      const fragmentedPacket = await this.performFragmentedLookup(null, (fragment) => {
        const trackData = fragment.trackData.get(this.internalTrack.id);
        if (!trackData) {
          return { sampleIndex: -1, correctSampleFound: false };
        }
        const index = binarySearchLessOrEqual(trackData.presentationTimestamps, timestampInTimescale, (x) => x.presentationTimestamp);
        const sampleIndex2 = index !== -1 ? trackData.presentationTimestamps[index].sampleIndex : -1;
        const correctSampleFound = index !== -1 && timestampInTimescale < trackData.endTimestamp;
        return { sampleIndex: sampleIndex2, correctSampleFound };
      }, timestampInTimescale, timestampInTimescale, options);
      if (!regularPacket || !fragmentedPacket) {
        return regularPacket ?? fragmentedPacket;
      }
      return regularPacket.timestamp > fragmentedPacket.timestamp ? regularPacket : fragmentedPacket;
    }
    async getNextPacket(packet, options) {
      const nextEac3Frame = this.nextEac3Frames.get(packet);
      if (nextEac3Frame) {
        return nextEac3Frame;
      }
      const regularSampleIndex = this.packetToSampleIndex.get(packet);
      if (regularSampleIndex !== void 0) {
        const regularPacket = await this.fetchPacketForSampleIndex(regularSampleIndex + 1, options);
        if (regularPacket || !this.internalTrack.demuxer.isFragmented) {
          return regularPacket;
        }
        return this.fetchFirstFragmentedPacket(false, options);
      }
      const locationInFragment = this.packetToFragmentLocation.get(packet);
      if (locationInFragment === void 0) {
        throw new Error("Packet was not created from this track.");
      }
      return this.performFragmentedLookup(
        locationInFragment.fragment,
        (fragment) => {
          if (fragment === locationInFragment.fragment) {
            const trackData = fragment.trackData.get(this.internalTrack.id);
            if (locationInFragment.sampleIndex + 1 < trackData.samples.length) {
              return {
                sampleIndex: locationInFragment.sampleIndex + 1,
                correctSampleFound: true
              };
            }
          } else {
            const trackData = fragment.trackData.get(this.internalTrack.id);
            if (trackData) {
              return {
                sampleIndex: 0,
                correctSampleFound: true
              };
            }
          }
          return {
            sampleIndex: -1,
            correctSampleFound: false
          };
        },
        -Infinity,
        // Use -Infinity as a search timestamp to avoid using the lookup entries
        Infinity,
        options
      );
    }
    async getKeyPacket(timestamp, options) {
      const timestampInTimescale = this.mapTimestampIntoTimescale(timestamp);
      const sampleTable = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack);
      const sampleIndex = getKeyframeSampleIndexForTimestamp(sampleTable, timestampInTimescale);
      const regularPacket = await this.fetchPacketForSampleIndex(sampleIndex, options, timestampInTimescale);
      if (!this.internalTrack.demuxer.isFragmented) {
        return regularPacket;
      }
      const fragmentedPacket = await this.performFragmentedLookup(null, (fragment) => {
        const trackData = fragment.trackData.get(this.internalTrack.id);
        if (!trackData) {
          return { sampleIndex: -1, correctSampleFound: false };
        }
        const index = findLastIndex(trackData.presentationTimestamps, (x) => {
          const sample = trackData.samples[x.sampleIndex];
          return sample.isKeyFrame && x.presentationTimestamp <= timestampInTimescale;
        });
        const sampleIndex2 = index !== -1 ? trackData.presentationTimestamps[index].sampleIndex : -1;
        const correctSampleFound = index !== -1 && timestampInTimescale < trackData.endTimestamp;
        return { sampleIndex: sampleIndex2, correctSampleFound };
      }, timestampInTimescale, timestampInTimescale, options, true);
      if (!regularPacket || !fragmentedPacket) {
        return regularPacket ?? fragmentedPacket;
      }
      return regularPacket.timestamp > fragmentedPacket.timestamp ? regularPacket : fragmentedPacket;
    }
    async getNextKeyPacket(packet, options) {
      const nextEac3Frame = this.nextEac3Frames.get(packet);
      if (nextEac3Frame) {
        return nextEac3Frame;
      }
      const regularSampleIndex = this.packetToSampleIndex.get(packet);
      if (regularSampleIndex !== void 0) {
        const sampleTable = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack);
        const nextKeyFrameSampleIndex = getNextKeyframeIndexForSample(sampleTable, regularSampleIndex);
        const regularPacket = await this.fetchPacketForSampleIndex(nextKeyFrameSampleIndex, options);
        if (regularPacket || !this.internalTrack.demuxer.isFragmented) {
          return regularPacket;
        }
        return this.fetchFirstFragmentedPacket(true, options);
      }
      const locationInFragment = this.packetToFragmentLocation.get(packet);
      if (locationInFragment === void 0) {
        throw new Error("Packet was not created from this track.");
      }
      return this.performFragmentedLookup(
        locationInFragment.fragment,
        (fragment) => {
          if (fragment === locationInFragment.fragment) {
            const trackData = fragment.trackData.get(this.internalTrack.id);
            for (let i = locationInFragment.sampleIndex + 1; i < trackData.samples.length; i++) {
              if (trackData.samples[i].isKeyFrame) {
                return {
                  sampleIndex: i,
                  correctSampleFound: true
                };
              }
            }
          } else {
            const trackData = fragment.trackData.get(this.internalTrack.id);
            if (trackData && trackData.firstKeyFrameTimestamp !== null) {
              const keyFrameIndex = trackData.samples.findIndex((x) => x.isKeyFrame);
              assert(keyFrameIndex !== -1);
              return {
                sampleIndex: keyFrameIndex,
                correctSampleFound: true
              };
            }
          }
          return {
            sampleIndex: -1,
            correctSampleFound: false
          };
        },
        -Infinity,
        // Use -Infinity as a search timestamp to avoid using the lookup entries
        Infinity,
        options
      );
    }
    fetchFirstFragmentedPacket(keyPacketsOnly, options) {
      return this.performFragmentedLookup(
        null,
        (fragment) => {
          const trackData = fragment.trackData.get(this.internalTrack.id);
          const sampleIndex = trackData?.samples.findIndex((x) => !keyPacketsOnly || x.isKeyFrame) ?? -1;
          return {
            sampleIndex,
            correctSampleFound: sampleIndex !== -1
          };
        },
        -Infinity,
        // Use -Infinity as a search timestamp to avoid using the lookup entries
        Infinity,
        options
      );
    }
    async fetchPacketForSampleIndex(sampleIndex, options, searchTimestamp = -Infinity) {
      if (sampleIndex === -1) {
        return null;
      }
      const sampleTable = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack);
      const sampleInfo = getSampleInfo(sampleTable, sampleIndex);
      if (!sampleInfo) {
        return null;
      }
      const fileSize = this.internalTrack.demuxer.reader.fileSize;
      if (fileSize !== null && sampleInfo.sampleOffset + sampleInfo.sampleSize > fileSize) {
        return null;
      }
      let data;
      if (options.metadataOnly && this.internalTrack.info?.codec !== "eac3") {
        data = PLACEHOLDER_DATA;
      } else {
        let slice = this.internalTrack.demuxer.reader.requestSlice(sampleInfo.sampleOffset, sampleInfo.sampleSize);
        if (isThenable(slice))
          slice = await slice;
        if (!slice) {
          return null;
        }
        data = readBytes(slice, sampleInfo.sampleSize);
        if (this.internalTrack.encryptionInfo) {
          let sampleEncryption = null;
          if (this.internalTrack.encryptionAuxInfo) {
            const entries = await resolveEncryptionAuxInfo(this.internalTrack.demuxer.reader, this.internalTrack.encryptionInfo, this.internalTrack.encryptionAuxInfo);
            if (sampleIndex < entries.length) {
              sampleEncryption = entries[sampleIndex];
            }
          }
          sampleEncryption ??= getDefaultSampleEncryption(this.internalTrack.encryptionInfo);
          if (sampleEncryption) {
            data = await decryptSample(this.internalTrack, sampleEncryption, data, null);
          }
        }
      }
      const timestamp = (sampleInfo.presentationTimestamp - this.internalTrack.timestampOffset) / this.internalTrack.timescale;
      const duration = sampleInfo.duration / this.internalTrack.timescale;
      const packet = new EncodedPacket(data, sampleInfo.isKeyFrame ? "key" : "delta", timestamp, duration, sampleIndex, sampleInfo.sampleSize);
      if (this.internalTrack.info?.codec === "eac3") {
        return this.splitEac3Sample(packet, options, searchTimestamp, this.packetToSampleIndex, sampleIndex);
      }
      this.packetToSampleIndex.set(packet, sampleIndex);
      return packet;
    }
    async fetchPacketInFragment(fragment, sampleIndex, options, searchTimestamp) {
      if (sampleIndex === -1) {
        return null;
      }
      const trackData = fragment.trackData.get(this.internalTrack.id);
      const fragmentSample = trackData.samples[sampleIndex];
      assert(fragmentSample);
      const fileSize = this.internalTrack.demuxer.reader.fileSize;
      if (fileSize !== null && fragmentSample.byteOffset + fragmentSample.byteSize > fileSize) {
        return null;
      }
      let data;
      if (options.metadataOnly && this.internalTrack.info?.codec !== "eac3") {
        data = PLACEHOLDER_DATA;
      } else {
        let slice = this.internalTrack.demuxer.reader.requestSlice(fragmentSample.byteOffset, fragmentSample.byteSize);
        if (isThenable(slice))
          slice = await slice;
        if (!slice) {
          return null;
        }
        data = readBytes(slice, fragmentSample.byteSize);
        if (this.internalTrack.encryptionInfo) {
          const sampleEncryption = fragmentSample.encryption ?? getDefaultSampleEncryption(this.internalTrack.encryptionInfo);
          if (sampleEncryption) {
            data = await decryptSample(this.internalTrack, sampleEncryption, data, fragment);
          }
        }
      }
      const timestamp = (fragmentSample.presentationTimestamp - this.internalTrack.timestampOffset) / this.internalTrack.timescale;
      const duration = fragmentSample.duration / this.internalTrack.timescale;
      const packet = new EncodedPacket(data, fragmentSample.isKeyFrame ? "key" : "delta", timestamp, duration, fragment.moofOffset + sampleIndex, fragmentSample.byteSize);
      if (this.internalTrack.info?.codec === "eac3") {
        return this.splitEac3Sample(packet, options, searchTimestamp, this.packetToFragmentLocation, {
          fragment,
          sampleIndex
        });
      }
      this.packetToFragmentLocation.set(packet, { fragment, sampleIndex });
      return packet;
    }
    /** Looks for a packet in the fragments while trying to load as few fragments as possible to retrieve it. */
    async performFragmentedLookup(startFragment, getMatchInFragment, searchTimestamp, latestTimestamp, options, requireKeyFrame = false) {
      const { demuxer, fragmentLookupTable, fragmentPositionCache } = this.internalTrack;
      let bestFragment = null;
      let bestSampleIndex = -1;
      if (startFragment) {
        const { sampleIndex, correctSampleFound } = getMatchInFragment(startFragment);
        if (correctSampleFound) {
          return this.fetchPacketInFragment(startFragment, sampleIndex, options, searchTimestamp);
        }
        if (sampleIndex !== -1) {
          bestFragment = startFragment;
          bestSampleIndex = sampleIndex;
        }
      }
      let lookupEntryIndex = binarySearchLessOrEqual(fragmentLookupTable, searchTimestamp, (x) => x.timestamp);
      let positionCacheIndex = binarySearchLessOrEqual(fragmentPositionCache, searchTimestamp, (x) => x.startTimestamp);
      let stopPos = Infinity;
      while (true) {
        while (lookupEntryIndex !== -1 && fragmentLookupTable[lookupEntryIndex].moofOffset >= stopPos) {
          lookupEntryIndex--;
        }
        while (positionCacheIndex !== -1 && (fragmentPositionCache[positionCacheIndex].moofOffset >= stopPos || requireKeyFrame && !fragmentPositionCache[positionCacheIndex].hasKeyFrame)) {
          positionCacheIndex--;
        }
        const lookupEntryPosition = Math.max(fragmentLookupTable[lookupEntryIndex]?.moofOffset ?? 0, fragmentPositionCache[positionCacheIndex]?.moofOffset ?? 0) || null;
        let currentPos;
        let currentFragment = null;
        if (!startFragment) {
          currentPos = lookupEntryPosition ?? 0;
        } else {
          if (lookupEntryPosition === null || startFragment.moofOffset >= lookupEntryPosition) {
            currentPos = startFragment.moofOffset + startFragment.moofSize;
            currentFragment = startFragment;
          } else {
            currentPos = lookupEntryPosition;
          }
        }
        const scanStartPos = currentFragment ? currentFragment.moofOffset : currentPos;
        while (currentPos < stopPos) {
          if (currentFragment) {
            const trackData = currentFragment.trackData.get(this.internalTrack.id);
            if (trackData && trackData.startTimestamp > latestTimestamp) {
              break;
            }
            currentFragment = null;
          }
          const summary = demuxer.fragmentSummaries.get(currentPos);
          if (summary && !summary.trackIds.has(this.internalTrack.id)) {
            currentPos += summary.moofSize;
            continue;
          }
          let slice = demuxer.reader.requestSliceRange(currentPos, MIN_BOX_HEADER_SIZE, MAX_BOX_HEADER_SIZE);
          if (isThenable(slice))
            slice = await slice;
          if (!slice)
            break;
          const boxStartPos = currentPos;
          const boxInfo = readBoxHeader(slice);
          if (!boxInfo) {
            break;
          }
          if (boxInfo.name === "moof") {
            currentFragment = await demuxer.readFragment(boxStartPos);
            if (!currentFragment) {
              break;
            }
            const { sampleIndex, correctSampleFound } = getMatchInFragment(currentFragment);
            if (correctSampleFound) {
              return this.fetchPacketInFragment(currentFragment, sampleIndex, options, searchTimestamp);
            }
            if (sampleIndex !== -1) {
              bestFragment = currentFragment;
              bestSampleIndex = sampleIndex;
            }
          }
          currentPos = boxStartPos + boxInfo.totalSize;
        }
        if (lookupEntryPosition === null || bestFragment && bestFragment.moofOffset >= lookupEntryPosition) {
          break;
        }
        stopPos = scanStartPos;
        startFragment = null;
      }
      if (bestFragment) {
        return this.fetchPacketInFragment(bestFragment, bestSampleIndex, options, searchTimestamp);
      }
      return null;
    }
    splitEac3Sample(samplePacket, options, searchTimestamp, locations, location2) {
      const info = this.internalTrack.info;
      assert(info?.type === "audio");
      const frames = splitEac3AudioFrames(samplePacket.data) ?? [{
        offset: 0,
        size: samplePacket.data.byteLength,
        blockCount: 6
      }];
      const searchTimestampInSeconds = (searchTimestamp - this.internalTrack.timestampOffset) / this.internalTrack.timescale;
      let match = null;
      let previousPacket = null;
      let blocksBefore = 0;
      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        const timestamp = samplePacket.timestamp + 256 * blocksBefore / info.sampleRate;
        const duration = frames.length === 1 ? samplePacket.duration : 256 * frame.blockCount / info.sampleRate;
        const packet = new EncodedPacket(options.metadataOnly ? PLACEHOLDER_DATA : samplePacket.data.subarray(frame.offset, frame.offset + frame.size), "key", timestamp, duration, 8 * samplePacket.sequenceNumber + i, frame.size);
        locations.set(packet, location2);
        if (previousPacket) {
          this.nextEac3Frames.set(previousPacket, packet);
        }
        if (i === 0 || timestamp <= searchTimestampInSeconds) {
          match = packet;
        }
        previousPacket = packet;
        blocksBefore += frame.blockCount;
      }
      assert(match);
      return match;
    }
  };
  var IsobmffVideoTrackBacking = class extends IsobmffTrackBacking {
    constructor(internalTrack) {
      super(internalTrack);
      this.decoderConfigPromise = null;
    }
    getType() {
      return "video";
    }
    getCodec() {
      return this.internalTrack.info.codec;
    }
    getCodedWidth() {
      return this.internalTrack.info.width;
    }
    getCodedHeight() {
      return this.internalTrack.info.height;
    }
    getSquarePixelWidth() {
      return this.internalTrack.info.squarePixelWidth;
    }
    getSquarePixelHeight() {
      return this.internalTrack.info.squarePixelHeight;
    }
    getTransformationMatrix() {
      return [...this.internalTrack.matrix];
    }
    async getColorSpace() {
      const decoderConfig = await this.getDecoderConfig();
      if (!decoderConfig) {
        return this.internalTrack.info.colorSpace;
      }
      return {
        primaries: decoderConfig.colorSpace?.primaries,
        transfer: decoderConfig.colorSpace?.transfer,
        matrix: decoderConfig.colorSpace?.matrix,
        fullRange: decoderConfig.colorSpace?.fullRange
      };
    }
    async canBeTransparent() {
      return this.internalTrack.info.codec === "prores" && (this.internalTrack.info.proresFormat === "ap4h" || this.internalTrack.info.proresFormat === "ap4x");
    }
    async getDecoderConfig() {
      if (!this.internalTrack.info.codec) {
        return null;
      }
      return this.decoderConfigPromise ??= (async () => {
        if (this.internalTrack.info.codec === "avc" && !this.internalTrack.info.codecDescription) {
          const firstPacket = await this.getFirstPacket({});
          this.internalTrack.info.avcCodecInfo = firstPacket && extractAvcDecoderConfigurationRecord(firstPacket.data);
        } else if (this.internalTrack.info.codec === "hevc" && !this.internalTrack.info.codecDescription) {
          const firstPacket = await this.getFirstPacket({});
          this.internalTrack.info.hevcCodecInfo = firstPacket && extractHevcDecoderConfigurationRecord(firstPacket.data);
        } else if (this.internalTrack.info.codec === "vp9" && (!this.internalTrack.info.vp9CodecInfo || !vp9CodecInfoHasColorInfo(this.internalTrack.info.vp9CodecInfo))) {
          const firstPacket = await this.getFirstPacket({});
          const packetInfo = firstPacket && extractVp9CodecInfoFromPacket(firstPacket.data);
          if (packetInfo) {
            this.internalTrack.info.vp9CodecInfo = {
              ...this.internalTrack.info.vp9CodecInfo ?? packetInfo,
              videoFullRangeFlag: packetInfo.videoFullRangeFlag,
              colourPrimaries: packetInfo.colourPrimaries,
              transferCharacteristics: packetInfo.transferCharacteristics,
              matrixCoefficients: packetInfo.matrixCoefficients
            };
          }
        } else if (this.internalTrack.info.codec === "av1" && (!this.internalTrack.info.av1CodecInfo || !av1CodecInfoHasColorInfo(this.internalTrack.info.av1CodecInfo))) {
          const firstPacket = await this.getFirstPacket({});
          const packetInfo = firstPacket && extractAv1CodecInfoFromPacket(firstPacket.data);
          if (packetInfo) {
            this.internalTrack.info.av1CodecInfo = packetInfo;
          }
        } else if (this.internalTrack.info.codec === "prores" && !this.internalTrack.info.proresCodecInfo) {
          const firstPacket = await this.getFirstPacket({});
          this.internalTrack.info.proresCodecInfo = firstPacket && extractProresCodecInfoFromPacket(firstPacket.data);
        }
        if (!colorSpaceIsComplete(this.internalTrack.info.colorSpace)) {
          const colorSpace = extractColorSpace(this.internalTrack.info);
          this.internalTrack.info.colorSpace.primaries ??= colorSpace.primaries;
          this.internalTrack.info.colorSpace.transfer ??= colorSpace.transfer;
          this.internalTrack.info.colorSpace.matrix ??= colorSpace.matrix;
          this.internalTrack.info.colorSpace.fullRange ??= colorSpace.fullRange;
        }
        const config = {
          codec: extractVideoCodecString(this.internalTrack.info),
          codedWidth: this.internalTrack.info.width,
          codedHeight: this.internalTrack.info.height,
          description: this.internalTrack.info.codecDescription ?? void 0,
          colorSpace: this.internalTrack.info.colorSpace
        };
        if (this.internalTrack.info.width !== this.internalTrack.info.squarePixelWidth || this.internalTrack.info.height !== this.internalTrack.info.squarePixelHeight) {
          config.displayAspectWidth = this.internalTrack.info.squarePixelWidth;
          config.displayAspectHeight = this.internalTrack.info.squarePixelHeight;
        }
        return config;
      })();
    }
  };
  var IsobmffAudioTrackBacking = class extends IsobmffTrackBacking {
    constructor(internalTrack) {
      super(internalTrack);
      this.decoderConfigPromise = null;
    }
    getType() {
      return "audio";
    }
    getCodec() {
      return this.internalTrack.info.codec;
    }
    getNumberOfChannels() {
      return this.internalTrack.info.numberOfChannels;
    }
    getSampleRate() {
      return this.internalTrack.info.sampleRate;
    }
    async getDecoderConfig() {
      if (!this.internalTrack.info.codec) {
        return null;
      }
      return this.decoderConfigPromise ??= (async () => {
        if (this.internalTrack.info.codec === "dts" && !this.internalTrack.info.dtsFormat) {
          const firstPacket = await this.getFirstPacket({});
          this.internalTrack.info.dtsFormat = firstPacket && extractDtsFourCcFromPacket(firstPacket.data);
        }
        return {
          codec: extractAudioCodecString(this.internalTrack.info),
          numberOfChannels: this.internalTrack.info.numberOfChannels,
          sampleRate: this.internalTrack.info.sampleRate,
          description: this.internalTrack.info.codecDescription ?? void 0
        };
      })();
    }
  };
  var getSampleIndexForTimestamp = (sampleTable, timescaleUnits) => {
    if (sampleTable.sortedCompositionTimeOffsets) {
      return performPresentationTimeLookup(sampleTable, timescaleUnits, false);
    } else {
      const index = binarySearchLessOrEqual(sampleTable.sampleTimingEntries, timescaleUnits, (x) => x.startDecodeTimestamp);
      if (index === -1) {
        return -1;
      }
      const entry = sampleTable.sampleTimingEntries[index];
      if (entry.delta === 0) {
        return entry.startIndex + entry.count - 1;
      }
      return entry.startIndex + Math.min(Math.floor((timescaleUnits - entry.startDecodeTimestamp) / entry.delta), entry.count - 1);
    }
  };
  var getKeyframeSampleIndexForTimestamp = (sampleTable, timescaleUnits) => {
    if (!sampleTable.keySampleIndices) {
      return getSampleIndexForTimestamp(sampleTable, timescaleUnits);
    }
    if (sampleTable.sortedCompositionTimeOffsets) {
      return performPresentationTimeLookup(sampleTable, timescaleUnits, true);
    } else {
      const sampleIndex = getSampleIndexForTimestamp(sampleTable, timescaleUnits);
      const index = binarySearchLessOrEqual(sampleTable.keySampleIndices, sampleIndex, (x) => x);
      return sampleTable.keySampleIndices[index] ?? -1;
    }
  };
  var getSampleInfo = (sampleTable, sampleIndex) => {
    if (sampleIndex >= sampleTable.sampleCount) {
      return null;
    }
    const timingEntryIndex = binarySearchLessOrEqual(sampleTable.sampleTimingEntries, sampleIndex, (x) => x.startIndex);
    const timingEntry = sampleTable.sampleTimingEntries[timingEntryIndex];
    const decodeTimestamp = timingEntry.startDecodeTimestamp + (sampleIndex - timingEntry.startIndex) * timingEntry.delta;
    let presentationTimestamp = decodeTimestamp;
    const offsetEntryIndex = binarySearchLessOrEqual(sampleTable.sampleCompositionTimeOffsets, sampleIndex, (x) => x.startIndex);
    const offsetEntry = sampleTable.sampleCompositionTimeOffsets[offsetEntryIndex];
    if (offsetEntry && sampleIndex - offsetEntry.startIndex < offsetEntry.count) {
      presentationTimestamp += offsetEntry.offset;
    }
    const sampleSize = sampleTable.sampleSizes[Math.min(sampleIndex, sampleTable.sampleSizes.length - 1)];
    const chunkEntryIndex = binarySearchLessOrEqual(sampleTable.sampleToChunk, sampleIndex, (x) => x.startSampleIndex);
    const chunkEntry = sampleTable.sampleToChunk[chunkEntryIndex];
    const chunkIndex = chunkEntry.startChunkIndex + Math.floor((sampleIndex - chunkEntry.startSampleIndex) / chunkEntry.samplesPerChunk);
    const chunkOffset = sampleTable.chunkOffsets[chunkIndex];
    const startSampleIndexOfChunk = chunkEntry.startSampleIndex + (chunkIndex - chunkEntry.startChunkIndex) * chunkEntry.samplesPerChunk;
    let sampleOffset = chunkOffset;
    if (sampleTable.sampleSizes.length === 1) {
      sampleOffset += sampleSize * (sampleIndex - startSampleIndexOfChunk);
    } else {
      sampleOffset += sampleTable.cumulativeSampleSizes[sampleIndex] - sampleTable.cumulativeSampleSizes[startSampleIndexOfChunk];
    }
    let duration = timingEntry.delta;
    if (sampleTable.sortedCompositionTimeOffsets) {
      const nextPresentationTimestamp = getNextPresentationTimestamp(sampleTable, sampleIndex, presentationTimestamp);
      if (nextPresentationTimestamp !== null) {
        duration = nextPresentationTimestamp - presentationTimestamp;
      }
    }
    return {
      presentationTimestamp,
      duration,
      sampleOffset,
      sampleSize,
      chunkOffset,
      isKeyFrame: sampleTable.keySampleIndices ? binarySearchExact(sampleTable.keySampleIndices, sampleIndex, (x) => x) !== -1 : true
    };
  };
  var performPresentationTimeLookup = (sampleTable, timestamp, keyFramesOnly) => {
    const entries = sampleTable.sortedCompositionTimeOffsets;
    let bestSampleIndex = -1;
    let bestTimestamp = -Infinity;
    const startIndex = binarySearchLessOrEqual(entries, timestamp, (x) => x.startTimestamp);
    for (let i = startIndex; i >= 0; i--) {
      const entry = entries[i];
      if (entry.maxLastTimestamp < bestTimestamp) {
        break;
      }
      let sampleIndex = entry.lastTimestamp <= timestamp ? entry.startIndex + entry.count - 1 : findFirstSampleInEntry(sampleTable, entry, (_, otherTimestamp) => otherTimestamp > timestamp) - 1;
      if (keyFramesOnly) {
        const keySampleIndex = binarySearchLessOrEqual(sampleTable.keySampleIndices, sampleIndex, (x) => x);
        sampleIndex = sampleTable.keySampleIndices[keySampleIndex] ?? -1;
      }
      if (sampleIndex < entry.startIndex) {
        continue;
      }
      const presentationTimestamp = getDecodeTimestamp(sampleTable, sampleIndex) + entry.offset;
      if (presentationTimestamp > bestTimestamp || presentationTimestamp === bestTimestamp && sampleIndex > bestSampleIndex) {
        bestSampleIndex = sampleIndex;
        bestTimestamp = presentationTimestamp;
      }
    }
    return bestSampleIndex;
  };
  var getNextPresentationTimestamp = (sampleTable, sampleIndex, presentationTimestamp) => {
    const entries = sampleTable.sortedCompositionTimeOffsets;
    const lastStartedEntryIndex = binarySearchLessOrEqual(entries, presentationTimestamp, (x) => x.startTimestamp);
    let nextTimestamp = entries[lastStartedEntryIndex + 1]?.startTimestamp ?? null;
    for (let i = lastStartedEntryIndex; i >= 0; i--) {
      const entry = entries[i];
      if (entry.maxLastTimestamp < presentationTimestamp) {
        break;
      }
      const nextSampleIndex = findFirstSampleInEntry(sampleTable, entry, (otherSampleIndex, otherTimestamp) => otherTimestamp > presentationTimestamp || otherTimestamp === presentationTimestamp && otherSampleIndex > sampleIndex);
      if (nextSampleIndex === entry.startIndex + entry.count) {
        continue;
      }
      const timestamp = getDecodeTimestamp(sampleTable, nextSampleIndex) + entry.offset;
      if (nextTimestamp === null || timestamp < nextTimestamp) {
        nextTimestamp = timestamp;
      }
    }
    return nextTimestamp;
  };
  var findFirstSampleInEntry = (sampleTable, entry, predicate) => {
    let low = entry.startIndex;
    let high = entry.startIndex + entry.count;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (predicate(mid, getDecodeTimestamp(sampleTable, mid) + entry.offset)) {
        high = mid;
      } else {
        low = mid + 1;
      }
    }
    return low;
  };
  var getDecodeTimestamp = (sampleTable, sampleIndex) => {
    const timingEntryIndex = binarySearchLessOrEqual(sampleTable.sampleTimingEntries, sampleIndex, (x) => x.startIndex);
    const timingEntry = sampleTable.sampleTimingEntries[timingEntryIndex];
    return timingEntry.startDecodeTimestamp + (sampleIndex - timingEntry.startIndex) * timingEntry.delta;
  };
  var getNextKeyframeIndexForSample = (sampleTable, sampleIndex) => {
    if (!sampleTable.keySampleIndices) {
      return sampleIndex + 1;
    }
    const index = binarySearchLessOrEqual(sampleTable.keySampleIndices, sampleIndex, (x) => x);
    return sampleTable.keySampleIndices[index + 1] ?? -1;
  };
  var offsetFragmentTrackDataByTimestamp = (trackData, timestamp) => {
    trackData.startTimestamp += timestamp;
    trackData.endTimestamp += timestamp;
    trackData.endDecodeTimestamp += timestamp;
    for (const sample of trackData.samples) {
      sample.presentationTimestamp += timestamp;
    }
    for (const entry of trackData.presentationTimestamps) {
      entry.presentationTimestamp += timestamp;
    }
  };
  var readMatrix = (slice) => {
    return [
      readFixed_16_16(slice),
      readFixed_16_16(slice),
      readFixed_2_30(slice),
      readFixed_16_16(slice),
      readFixed_16_16(slice),
      readFixed_2_30(slice),
      readFixed_16_16(slice),
      readFixed_16_16(slice),
      readFixed_2_30(slice)
    ];
  };
  var applySpsPixelAspectRatio = (track, pixelAspectRatio) => {
    const info = track.info;
    if (info.type !== "video") {
      return;
    }
    const { num, den } = pixelAspectRatio;
    if (!(num > 0 && den > 0) || num === den) {
      return;
    }
    if (num > den) {
      info.squarePixelWidth = Math.round(info.width * num / den);
      info.squarePixelHeight = info.height;
    } else {
      info.squarePixelWidth = info.width;
      info.squarePixelHeight = Math.round(info.height * den / num);
    }
  };
  var capEntryCounts = (entries, sampleCount) => {
    while (entries.length > 0 && last(entries).startIndex >= sampleCount) {
      entries.pop();
    }
    const lastEntry = last(entries);
    if (lastEntry) {
      lastEntry.count = Math.min(lastEntry.count, sampleCount - lastEntry.startIndex);
    }
  };
  var getOrCreateEncryptionAuxInfo = (track, fragmentTrackState) => {
    if (fragmentTrackState) {
      return fragmentTrackState.encryptionAuxInfo ??= {
        defaultSampleInfoSize: 0,
        sampleSizes: null,
        sampleCount: 0,
        offset: null,
        resolved: null
      };
    } else {
      return track.encryptionAuxInfo ??= {
        defaultSampleInfoSize: 0,
        sampleSizes: null,
        sampleCount: 0,
        offset: null,
        resolved: null
      };
    }
  };
  var resolveEncryptionAuxInfo = async (reader, encryptionInfo, aux) => {
    if (aux.resolved) {
      return aux.resolved;
    }
    if (aux.offset === null || aux.sampleCount === 0) {
      throw new Error("Incomplete saiz/saio info; cannot resolve encryption data.");
    }
    let totalSize = 0;
    if (aux.defaultSampleInfoSize > 0) {
      totalSize = aux.defaultSampleInfoSize * aux.sampleCount;
    } else {
      assert(aux.sampleSizes);
      for (let i = 0; i < aux.sampleCount; i++) {
        totalSize += aux.sampleSizes[i];
      }
    }
    let slice = reader.requestSlice(aux.offset, totalSize);
    if (isThenable(slice))
      slice = await slice;
    if (!slice) {
      throw new Error("Failed to read auxiliary encryption info.");
    }
    const ivSize = encryptionInfo.defaultPerSampleIvSize;
    if (ivSize === null) {
      throw new Error("Invalid file: encrypted track is missing its tenc box.");
    }
    const entries = [];
    for (let i = 0; i < aux.sampleCount; i++) {
      const entrySize = aux.defaultSampleInfoSize > 0 ? aux.defaultSampleInfoSize : aux.sampleSizes[i];
      const iv = new Uint8Array(16);
      if (ivSize > 0) {
        iv.set(readBytes(slice, ivSize), 0);
      } else if (encryptionInfo.defaultConstantIv) {
        iv.set(encryptionInfo.defaultConstantIv, 0);
      } else {
        throw new Error("Invalid file: encrypted sample has no IV.");
      }
      let subsamples = null;
      if (entrySize > ivSize) {
        const subsampleCount = readU16Be(slice);
        subsamples = [];
        for (let j = 0; j < subsampleCount; j++) {
          const clearLen = readU16Be(slice);
          const protectedLen = readU32Be(slice);
          subsamples.push({ clearLen, protectedLen });
        }
      }
      entries.push({ iv, subsamples });
    }
    aux.resolved = entries;
    return entries;
  };
  var getDefaultSampleEncryption = (encryptionInfo) => {
    if (!encryptionInfo.defaultConstantIv) {
      return null;
    }
    return {
      iv: encryptionInfo.defaultConstantIv,
      subsamples: null
    };
  };
  var decryptSample = async (track, sampleEncryption, data, fragment) => {
    assert(track.encryptionInfo);
    const encryptionInfo = track.encryptionInfo;
    if (encryptionInfo.defaultKid === null) {
      throw new Error("Invalid file: encrypted track is missing its tenc box.");
    }
    const keyId = encryptionInfo.defaultKid;
    let keyBytes;
    const cacheEntry = track.demuxer.decryptionKeyCache.get(keyId);
    if (cacheEntry) {
      keyBytes = await cacheEntry;
    } else {
      if (!track.demuxer.input._formatOptions.isobmff?.resolveKeyId) {
        throw new Error("Encrypted media samples encountered. To decrypt them, please provide a callback for InputOptions.formatOptions.isobmff.resolveKeyId.");
      }
      const promise = (async () => {
        let psshBoxes = track.demuxer.psshBoxes;
        if (fragment) {
          psshBoxes = [
            ...psshBoxes,
            ...fragment.psshBoxes
          ].filter((x) => x.keyIds === null || x.keyIds.includes(keyId));
          for (let i = 0; i < psshBoxes.length - 1; i++) {
            for (let j = i + 1; j < psshBoxes.length; j++) {
              if (psshBoxesAreEqual(psshBoxes[i], psshBoxes[j])) {
                psshBoxes.splice(j, 1);
                j--;
              }
            }
          }
        }
        const keyResult = await track.demuxer.input._formatOptions.isobmff.resolveKeyId({ keyId, psshBoxes });
        if (!(typeof keyResult === "string" && keyResult.length === 32 && HEX_STRING_REGEX.test(keyResult) || keyResult instanceof Uint8Array && keyResult.byteLength === 16)) {
          throw new TypeError("resolveKeyId must return a 32-character hex string or a 16-byte Uint8Array containing the decryption key.");
        }
        return keyResult instanceof Uint8Array ? keyResult : hexStringToBytes(keyResult);
      })();
      track.demuxer.decryptionKeyCache.set(keyId, promise);
      keyBytes = await promise;
    }
    if (encryptionInfo.scheme === "cenc" || encryptionInfo.scheme === "cens") {
      return decryptCtr(keyBytes, encryptionInfo, sampleEncryption, data);
    } else {
      return decryptCbcs(keyBytes, encryptionInfo, sampleEncryption, data);
    }
  };
  var decryptCtr = async (key2, encryptionInfo, sampleEncryption, data) => {
    const counter = new Uint8Array(16);
    counter.set(sampleEncryption.iv, 0);
    const cryptoKey = await crypto.subtle.importKey("raw", key2, { name: "AES-CTR" }, false, ["decrypt"]);
    const cryptApply = async (input) => {
      const plaintext = await crypto.subtle.decrypt({ name: "AES-CTR", counter, length: 64 }, cryptoKey, input);
      return new Uint8Array(plaintext);
    };
    if (!sampleEncryption.subsamples) {
      return cryptApply(data);
    }
    assert(encryptionInfo.defaultCryptByteBlock !== null && encryptionInfo.defaultSkipByteBlock !== null);
    const cryptRanges = collectCryptRanges(sampleEncryption.subsamples, encryptionInfo.defaultCryptByteBlock, encryptionInfo.defaultSkipByteBlock, data.length);
    let totalCryptLen = 0;
    for (const range of cryptRanges) {
      for (const seg of range.perSubsample) {
        totalCryptLen += seg.length;
      }
    }
    const cryptBuffer = new Uint8Array(totalCryptLen);
    let writePos = 0;
    for (const range of cryptRanges) {
      for (const seg of range.perSubsample) {
        cryptBuffer.set(data.subarray(seg.offset, seg.offset + seg.length), writePos);
        writePos += seg.length;
      }
    }
    const plain = await cryptApply(cryptBuffer);
    const output = new Uint8Array(data);
    let readPos = 0;
    for (const range of cryptRanges) {
      for (const seg of range.perSubsample) {
        output.set(plain.subarray(readPos, readPos + seg.length), seg.offset);
        readPos += seg.length;
      }
    }
    return output;
  };
  var decryptCbcs = (key2, encryptionInfo, sampleEncryption, data) => {
    const ctx = new Aes128CbcContext();
    ctx.init({ key: key2, iv: sampleEncryption.iv });
    const cryptByteBlock = encryptionInfo.defaultCryptByteBlock;
    const skipByteBlock = encryptionInfo.defaultSkipByteBlock;
    assert(cryptByteBlock !== null && skipByteBlock !== null);
    if (!sampleEncryption.subsamples) {
      const output2 = new Uint8Array(data);
      const numBlocks = Math.floor(data.length / 16);
      for (let b = 0; b < numBlocks; b++) {
        const off = b * 16;
        ctx.in.set(data.subarray(off, off + 16));
        ctx.decrypt();
        output2.set(ctx.out, off);
      }
      return output2;
    }
    if (cryptByteBlock === 0 && skipByteBlock === 0) {
      throw new Error("cbcs with subsamples requires pattern encryption.");
    }
    const output = new Uint8Array(data);
    const cryptRanges = collectCryptRanges(sampleEncryption.subsamples, cryptByteBlock, skipByteBlock, data.length);
    const ivView = new DataView(sampleEncryption.iv.buffer, sampleEncryption.iv.byteOffset, 16);
    for (const range of cryptRanges) {
      ctx.iv[0] = ivView.getUint32(0, false);
      ctx.iv[1] = ivView.getUint32(4, false);
      ctx.iv[2] = ivView.getUint32(8, false);
      ctx.iv[3] = ivView.getUint32(12, false);
      for (const seg of range.perSubsample) {
        const numBlocks = seg.length / 16;
        for (let b = 0; b < numBlocks; b++) {
          const offset = seg.offset + b * 16;
          ctx.in.set(data.subarray(offset, offset + 16));
          ctx.decrypt();
          output.set(ctx.out, offset);
        }
      }
    }
    return output;
  };
  var collectCryptRanges = (subsamples, cryptByteBlock, skipByteBlock, dataLength) => {
    const ranges = [];
    const hasPattern = cryptByteBlock !== 0 || skipByteBlock !== 0;
    let cursor = 0;
    for (const subsample of subsamples) {
      if (cursor + subsample.clearLen + subsample.protectedLen > dataLength) {
        throw new Error("Invalid encryption info: subsamples exceed the sample size.");
      }
      cursor += subsample.clearLen;
      const perSubsample = [];
      if (!hasPattern) {
        if (subsample.protectedLen > 0) {
          perSubsample.push({ offset: cursor, length: subsample.protectedLen });
        }
        cursor += subsample.protectedLen;
      } else {
        let remaining = subsample.protectedLen;
        let pos = cursor;
        while (remaining > 0) {
          if (remaining < 16 * cryptByteBlock) {
            break;
          }
          const cryptBytes = 16 * cryptByteBlock;
          perSubsample.push({ offset: pos, length: cryptBytes });
          pos += cryptBytes;
          remaining -= cryptBytes;
          const skipBytes = Math.min(16 * skipByteBlock, remaining);
          pos += skipBytes;
          remaining -= skipBytes;
        }
        cursor += subsample.protectedLen;
      }
      ranges.push({ perSubsample });
    }
    return ranges;
  };

  // ../../../node_modules/mediabunny/dist/modules/src/source.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  polyfillSymbolDispose();
  var DEFAULT_MIN_READ_POSITION = 0;
  var DEFAULT_MAX_READ_POSITION = Infinity;
  var Source = class extends EventEmitter {
    constructor() {
      super();
      this._disposed = false;
      this._refCount = 0;
      this._usedForHls = false;
      this._refFinalizationRegistry = null;
      this._sizePromise = null;
      this.onread = null;
      if (typeof FinalizationRegistry !== "undefined") {
        this._refFinalizationRegistry = new FinalizationRegistry((source2) => {
          source2._decrementRefCount();
        });
      }
    }
    /**
     * Resolves with the total size of the file in bytes. This function is memoized, meaning only the first call
     * will retrieve the size.
     *
     * Returns null if the source is unsized.
     */
    async getSizeOrNull() {
      if (this._disposed) {
        throw new InputDisposedError();
      }
      return this._sizePromise ??= (async () => {
        let size = this._getFileSize();
        if (size !== void 0) {
          return size;
        }
        await this._read(0, 1, DEFAULT_MIN_READ_POSITION, DEFAULT_MAX_READ_POSITION);
        size = this._getFileSize();
        assert(size !== void 0);
        return size;
      })();
    }
    /**
     * Resolves with the total size of the file in bytes. This function is memoized, meaning only the first call
     * will retrieve the size.
     *
     * Throws an error if the source is unsized.
     */
    async getSize() {
      if (this._disposed) {
        throw new InputDisposedError();
      }
      const result = await this.getSizeOrNull();
      if (result === null) {
        throw new Error("Cannot determine the size of an unsized source.");
      }
      return result;
    }
    /**
     * Returns a new {@link RangedSource} that maps data onto this source using the given offset and length. If a length
     * is not provided, the ranged source spans until the end of this source's data.
     *
     * Useful for reading files that are embedded within larger files.
     */
    slice(offset, length) {
      if (!Number.isInteger(offset) || offset < 0) {
        throw new TypeError("offset must be a non-negative integer.");
      }
      if (length !== void 0 && (!Number.isInteger(length) || length < 0)) {
        throw new TypeError("length, when provided, must be a non-negative integer.");
      }
      return new RangedSource(this, offset, length);
    }
    /** @internal */
    _dispatchRead(start, end) {
      this.onread?.(start, end);
      this._emit("read", { start, end });
    }
    /**
     * Creates a new `SourceRef` pointing to this source. You are expected to call `.free()` on said `SourceRef` when
     * you're done with it.
     */
    ref() {
      return new SourceRef(this);
    }
    /** @internal */
    _incrementRefCount() {
      this._refCount++;
    }
    /** @internal */
    _decrementRefCount() {
      this._refCount--;
      if (this._refCount === 0) {
        this._dispose();
        this._disposed = true;
      }
    }
  };
  var SourceRef = class {
    /** @internal */
    constructor(source2) {
      this._freed = false;
      if (source2._disposed) {
        throw new Error("Cannot ref a disposed source.");
      }
      source2._incrementRefCount();
      source2._refFinalizationRegistry?.register(this, source2, this);
      this._source = source2;
    }
    /** The {@link Source} this ref references. Accessing this field throws an error after having freed the ref. */
    get source() {
      if (!this._source) {
        throw new Error("Can't get source; ref has already been freed.");
      }
      return this._source;
    }
    /** Whether or not this reference has been freed via {@link SourceRef.free}. */
    get freed() {
      return this._freed;
    }
    /**
     * Frees the ref, decrementing the source's internal reference count. If the source's internal reference count
     * reaches zero, it gets disposed. To catch bugs, this method throws if the ref is already freed.
     */
    free() {
      if (this._freed) {
        throw new Error("Illegal operation: double free on SourceRef.");
      }
      const source2 = this.source;
      assert(source2._refCount > 0);
      source2._decrementRefCount();
      source2._refFinalizationRegistry?.unregister(this);
      this._freed = true;
      this._source = null;
    }
    /**
     * Calls {@link SourceRef.free}.
     */
    [Symbol.dispose]() {
      if (!this.freed) {
        this.free();
      }
    }
  };
  var PathedSource = class extends Source {
    constructor(rootPath, requestHandler) {
      if (typeof rootPath !== "string") {
        throw new TypeError("rootPath must be a string.");
      }
      if (typeof requestHandler !== "function") {
        throw new TypeError("requestHandler must be a function.");
      }
      super();
      this.rootPath = rootPath;
      this.requestHandler = requestHandler;
    }
    /** @internal */
    _resolveRequest(request) {
      const result = this.requestHandler(request);
      const handle = (result2) => {
        if (!(result2 instanceof Source || result2 instanceof SourceRef)) {
          throw new TypeError("requestHandler must return or resolve to a Source or SourceRef.");
        }
        const ref = result2 instanceof Source ? result2.ref() : result2;
        ref.source._usedForHls ||= this._usedForHls;
        return ref;
      };
      if (isThenable(result)) {
        return result.then(handle);
      } else {
        return handle(result);
      }
    }
  };
  var sourceRequestsAreEqual = (a, b) => {
    return a.path === b.path;
  };
  var blobReaderRegistry = typeof FinalizationRegistry !== "undefined" ? new FinalizationRegistry((reader) => {
    void reader.cancel().catch(() => {
    });
  }) : null;
  var URL_SOURCE_MIN_LOAD_AMOUNT = 0.5 * 2 ** 20;
  var filePathSourceFinalizationRegistry = null;
  if (typeof FinalizationRegistry !== "undefined") {
    filePathSourceFinalizationRegistry = new FinalizationRegistry((fileHandle) => {
      void fileHandle.close();
    });
  }
  var CustomSource = class extends Source {
    /** Creates a new {@link CustomSource} whose behavior is specified by `options`.  */
    constructor(options) {
      if (!options || typeof options !== "object") {
        throw new TypeError("options must be an object.");
      }
      if (typeof options.getSize !== "function") {
        throw new TypeError("options.getSize must be a function.");
      }
      if (typeof options.read !== "function") {
        throw new TypeError("options.read must be a function.");
      }
      if (options.dispose !== void 0 && typeof options.dispose !== "function") {
        throw new TypeError("options.dispose, when provided, must be a function.");
      }
      if (options.handleUnhandledError !== void 0 && typeof options.handleUnhandledError !== "function") {
        throw new TypeError("options.handleUnhandledError, when provided, must be a function.");
      }
      if (options.maxCacheSize !== void 0 && (!isNumber(options.maxCacheSize) || options.maxCacheSize < 0)) {
        throw new TypeError("options.maxCacheSize, when provided, must be a non-negative number.");
      }
      if (options.prefetchProfile && !["none", "fileSystem", "network"].includes(options.prefetchProfile)) {
        throw new TypeError("options.prefetchProfile, when provided, must be one of 'none', 'fileSystem' or 'network'.");
      }
      super();
      this._readers = /* @__PURE__ */ new Set();
      this._pendingSize = null;
      this._options = options;
      this._orchestrator = new ReadOrchestrator({
        maxCacheSize: options.maxCacheSize ?? 8 * 2 ** 20,
        maxWorkerCount: 2,
        // Fixed for now, *should* be fine
        prefetchProfile: PREFETCH_PROFILES[options.prefetchProfile ?? "none"],
        runWorker: this._runWorker.bind(this),
        handleUnhandledError: options.handleUnhandledError
      });
    }
    /** @internal */
    _getFileSize() {
      return this._orchestrator.fileSize ?? void 0;
    }
    /** @internal */
    _read(start, end, minReadPosition, maxReadPosition) {
      if (this._orchestrator.fileSize !== null) {
        return this._orchestrator.read(start, end, minReadPosition, maxReadPosition);
      }
      const result = this._pendingSize ?? this._options.getSize();
      if (isThenable(result)) {
        this._pendingSize = result;
        return result.then((size) => {
          if (!Number.isInteger(size) || size < 0) {
            throw new TypeError("options.getSize must return or resolve to a non-negative integer.");
          }
          if (this._disposed) {
            throw new InputDisposedError();
          }
          this._orchestrator.fileSize = size;
          if (end > size) {
            return null;
          }
          return this._orchestrator.read(start, end, minReadPosition, maxReadPosition);
        });
      } else {
        if (!Number.isInteger(result) || result < 0) {
          throw new TypeError("options.getSize must return or resolve to a non-negative integer.");
        }
        this._orchestrator.fileSize = result;
        if (end > result) {
          return null;
        }
        return this._orchestrator.read(start, end, minReadPosition, maxReadPosition);
      }
    }
    /** @internal */
    async _runWorker(worker) {
      while (worker.currentPos < worker.targetPos && !worker.aborted) {
        const originalCurrentPos = worker.currentPos;
        const originalTargetPos = worker.targetPos;
        let data = this._options.read(worker.currentPos, originalTargetPos);
        if (isThenable(data))
          data = await data;
        if (worker.aborted) {
          if (data instanceof ReadableStream) {
            await data.cancel().catch(() => {
            });
          }
          break;
        }
        if (data instanceof Uint8Array) {
          data = toUint8Array(data);
          if (data.length !== originalTargetPos - worker.currentPos) {
            throw new Error(`options.read returned a Uint8Array with unexpected length: Requested ${originalTargetPos - worker.currentPos} bytes, but got ${data.length}.`);
          }
          this._dispatchRead(worker.currentPos, worker.currentPos + data.length);
          this._orchestrator.supplyWorkerData(worker, data);
        } else if (data instanceof ReadableStream) {
          const reader = data.getReader();
          this._readers.add(reader);
          try {
            while (worker.currentPos < originalTargetPos && !worker.aborted) {
              const { done, value } = await reader.read();
              if (done) {
                if (worker.currentPos < originalTargetPos) {
                  throw new Error(`ReadableStream returned by options.read ended before supplying enough data. Requested ${originalTargetPos - originalCurrentPos} bytes, but got ${worker.currentPos - originalCurrentPos}`);
                }
                break;
              }
              if (!(value instanceof Uint8Array)) {
                throw new TypeError("ReadableStream returned by options.read must yield Uint8Array chunks.");
              }
              if (worker.aborted) {
                break;
              }
              const data2 = toUint8Array(value);
              this._dispatchRead(worker.currentPos, worker.currentPos + data2.length);
              this._orchestrator.supplyWorkerData(worker, data2);
            }
          } finally {
            this._readers.delete(reader);
            void reader.cancel().catch(() => {
            });
            reader.releaseLock();
          }
        } else {
          throw new TypeError("options.read must return or resolve to a Uint8Array or a ReadableStream.");
        }
      }
      this._orchestrator.signalWorkerStoppedRunning(worker);
    }
    /** @internal */
    _dispose() {
      this._orchestrator.dispose();
      for (const reader of this._readers) {
        void reader.cancel().catch(() => {
        });
      }
      this._readers.clear();
      this._options.dispose?.();
    }
  };
  var PREFETCH_PROFILES = {
    none: (start, end) => ({ start, end }),
    fileSystem: (start, end) => {
      const padding = 2 ** 16;
      start = Math.floor((start - padding) / padding) * padding;
      end = Math.ceil((end + padding) / padding) * padding;
      return { start, end };
    },
    network: (start, end, workers) => {
      const paddingStart = 2 ** 16;
      start = Math.max(0, Math.floor((start - paddingStart) / paddingStart) * paddingStart);
      for (const worker of workers) {
        const maxExtensionAmount = 8 * 2 ** 20;
        const thresholdPoint = Math.max((worker.startPos + worker.targetPos) / 2, worker.targetPos - maxExtensionAmount);
        if (closedIntervalsOverlap(start, end, thresholdPoint, worker.targetPos)) {
          const size = worker.targetPos - worker.startPos;
          const a = Math.ceil((size + 1) / maxExtensionAmount) * maxExtensionAmount;
          const b = 2 ** Math.ceil(Math.log2(size + 1));
          const extent = Math.min(b, a);
          end = Math.max(end, worker.startPos + extent);
        }
      }
      end = Math.max(end, start + URL_SOURCE_MIN_LOAD_AMOUNT);
      return {
        start,
        end
      };
    }
  };
  var ReadOrchestrator = class {
    constructor(options) {
      this.options = options;
      this.fileSize = null;
      this.nextAge = 0;
      this.workers = [];
      this.cache = [];
      this.currentCacheSize = 0;
      this.disposed = false;
      this.queuedReads = [];
    }
    read(innerStart, innerEnd, minReadPosition, maxReadPosition) {
      assert(!this.disposed);
      const prefetchRange = this.options.prefetchProfile(innerStart, innerEnd, this.workers);
      const outerStart = Math.max(prefetchRange.start, minReadPosition);
      const outerEnd = Math.min(prefetchRange.end, this.fileSize ?? Infinity, maxReadPosition);
      assert(outerStart <= innerStart && innerEnd <= outerEnd);
      let result = null;
      const innerCacheStartIndex = binarySearchLessOrEqual(this.cache, innerStart, (x) => x.start);
      const innerStartEntry = innerCacheStartIndex !== -1 ? this.cache[innerCacheStartIndex] : null;
      if (innerStartEntry && innerStartEntry.start <= innerStart && innerEnd <= innerStartEntry.end) {
        innerStartEntry.age = this.nextAge++;
        result = {
          bytes: innerStartEntry.bytes,
          view: innerStartEntry.view,
          offset: innerStartEntry.start
        };
      }
      const outerCacheStartIndex = binarySearchLessOrEqual(this.cache, outerStart, (x) => x.start);
      const bytes2 = result ? null : new Uint8Array(innerEnd - innerStart);
      let contiguousBytesWriteEnd = 0;
      let lastEnd = outerStart;
      const outerHoles = [];
      if (outerCacheStartIndex !== -1) {
        for (let i = outerCacheStartIndex; i < this.cache.length; i++) {
          const entry = this.cache[i];
          if (entry.start >= outerEnd) {
            break;
          }
          if (entry.end <= outerStart) {
            continue;
          }
          const cappedOuterStart = Math.max(outerStart, entry.start);
          const cappedOuterEnd = Math.min(outerEnd, entry.end);
          assert(cappedOuterStart <= cappedOuterEnd);
          if (lastEnd < cappedOuterStart) {
            outerHoles.push({ start: lastEnd, end: cappedOuterStart });
          }
          lastEnd = cappedOuterEnd;
          if (bytes2) {
            const cappedInnerStart = Math.max(innerStart, entry.start);
            const cappedInnerEnd = Math.min(innerEnd, entry.end);
            if (cappedInnerStart < cappedInnerEnd) {
              const relativeOffset = cappedInnerStart - innerStart;
              bytes2.set(entry.bytes.subarray(cappedInnerStart - entry.start, cappedInnerEnd - entry.start), relativeOffset);
              if (relativeOffset === contiguousBytesWriteEnd) {
                contiguousBytesWriteEnd = cappedInnerEnd - innerStart;
              }
            }
          }
          entry.age = this.nextAge++;
        }
        if (lastEnd < outerEnd) {
          outerHoles.push({ start: lastEnd, end: outerEnd });
        }
      } else {
        outerHoles.push({ start: outerStart, end: outerEnd });
      }
      if (bytes2 && contiguousBytesWriteEnd >= bytes2.length) {
        result = {
          bytes: bytes2,
          view: toDataView(bytes2),
          offset: innerStart
        };
      }
      if (outerHoles.length === 0) {
        assert(result);
        return result;
      }
      const { promise, resolve, reject } = promiseWithResolvers();
      const innerHoles = [];
      for (const outerHole of outerHoles) {
        const cappedStart = Math.max(innerStart, outerHole.start);
        const cappedEnd = Math.min(innerEnd, outerHole.end);
        if (cappedStart === outerHole.start && cappedEnd === outerHole.end) {
          innerHoles.push(outerHole);
        } else if (cappedStart < cappedEnd) {
          innerHoles.push({ start: cappedStart, end: cappedEnd });
        }
      }
      const pendingSlice = bytes2 && {
        start: innerStart,
        bytes: bytes2,
        holes: innerHoles,
        resolve,
        reject
      };
      outer: for (const outerHole of outerHoles) {
        for (const worker of this.workers) {
          const addedToWorker = this.checkHoleAgainstWorker(worker, outerHole, pendingSlice ? [pendingSlice] : []);
          if (addedToWorker) {
            this.checkQueuedReadsAgainstWorker(worker);
            continue outer;
          }
        }
        const strictTarget = outerHole.end < outerEnd || this.fileSize !== null;
        const newWorker = this.createWorker(outerHole.start, outerHole.end, strictTarget);
        if (newWorker) {
          if (pendingSlice) {
            newWorker.pendingSlices = [pendingSlice];
          }
          this.runWorker(newWorker);
        } else {
          let index = binarySearchLessOrEqual(this.queuedReads, outerHole.start, (x) => x.hole.start);
          let entry = index !== -1 ? this.queuedReads[index] : null;
          if (entry && outerHole.start <= entry.hole.end) {
            entry.hole.end = Math.max(entry.hole.end, outerHole.end);
            entry.strictTarget &&= strictTarget;
            if (pendingSlice) {
              entry.pendingSlices.push(pendingSlice);
            }
          } else {
            index++;
            entry = {
              hole: {
                // Clone the hole because it might be mutated later
                start: outerHole.start,
                end: outerHole.end
              },
              strictTarget,
              pendingSlices: pendingSlice ? [pendingSlice] : [],
              age: this.nextAge++
            };
            this.queuedReads.splice(index, 0, entry);
          }
          while (index + 1 < this.queuedReads.length) {
            const nextEntry = this.queuedReads[index + 1];
            if (nextEntry.hole.start > entry.hole.end) {
              break;
            }
            entry.hole.end = Math.max(entry.hole.end, nextEntry.hole.end);
            entry.pendingSlices.push(...nextEntry.pendingSlices);
            entry.strictTarget &&= nextEntry.strictTarget;
            entry.age = Math.min(entry.age, nextEntry.age);
            this.queuedReads.splice(index + 1, 1);
          }
        }
      }
      if (!result) {
        assert(bytes2);
        result = promise.then((bytes3) => bytes3 && {
          bytes: bytes3,
          view: toDataView(bytes3),
          offset: innerStart
        });
      } else {
        promise.catch((error) => {
          if (this.disposed) {
            return;
          }
          if (this.options.handleUnhandledError) {
            this.options.handleUnhandledError(error);
          } else {
            throw error;
          }
        });
      }
      return result;
    }
    checkHoleAgainstWorker(worker, hole, pendingSlices) {
      const gapTolerance = 2 ** 17;
      if (closedIntervalsOverlap(hole.start - gapTolerance, hole.start, worker.currentPos, worker.targetPos)) {
        worker.targetPos = Math.max(worker.targetPos, hole.end);
        for (let i = 0; i < pendingSlices.length; i++) {
          const pendingSlice = pendingSlices[i];
          if (!worker.pendingSlices.includes(pendingSlice)) {
            worker.pendingSlices.push(pendingSlice);
          }
        }
        if (!worker.running) {
          this.runWorker(worker);
        }
        return true;
      }
      return false;
    }
    checkQueuedReadsAgainstWorker(worker) {
      let wasTrueOnce = false;
      for (let i = 0; i < this.queuedReads.length; i++) {
        const queuedRead = this.queuedReads[i];
        const result = this.checkHoleAgainstWorker(worker, queuedRead.hole, queuedRead.pendingSlices);
        if (result) {
          this.queuedReads.splice(i, 1);
          i--;
          wasTrueOnce = true;
        } else if (wasTrueOnce) {
          break;
        }
      }
    }
    createWorker(startPos, targetPos, strictTarget) {
      if (this.workers.length >= this.options.maxWorkerCount) {
        let oldestWorker = null;
        let oldestIndex = null;
        for (let i = 0; i < this.workers.length; i++) {
          const worker2 = this.workers[i];
          if (!worker2.running && worker2.pendingSlices.length === 0 && (!oldestWorker || worker2.age < oldestWorker.age)) {
            oldestIndex = i;
            oldestWorker = worker2;
          }
        }
        if (oldestWorker) {
          assert(oldestIndex !== null);
          assert(oldestWorker.pendingSlices.length === 0);
          this.workers.splice(oldestIndex, 1);
          this.options.onIdleWorkerRemoved?.(oldestWorker);
        } else {
          return null;
        }
      }
      const worker = {
        startPos,
        currentPos: startPos,
        targetPos,
        strictTarget,
        running: false,
        // Due to async shenanigans, it can happen that workers are started after disposal. In this case, instead of
        // simply not creating the worker, we allow it to run but immediately label it as aborted, so it can then
        // shut itself down.
        aborted: this.disposed,
        pendingSlices: [],
        age: this.nextAge++
      };
      this.workers.push(worker);
      return worker;
    }
    runWorker(worker) {
      assert(!worker.running);
      assert(worker.currentPos < worker.targetPos);
      worker.running = true;
      worker.age = this.nextAge++;
      void this.options.runWorker(worker).catch((error) => {
        worker.running = false;
        if (worker.pendingSlices.length > 0) {
          worker.pendingSlices.forEach((x) => x.reject(error));
          worker.pendingSlices.length = 0;
        } else if (!worker.aborted && !this.disposed) {
          if (this.options.handleUnhandledError) {
            this.options.handleUnhandledError(error);
          } else {
            throw error;
          }
        }
      }).finally(() => {
        if (worker.running) {
          return;
        }
        if (this.queuedReads.length > 0) {
          let oldestIndex = 0;
          for (let i = 1; i < this.queuedReads.length; i++) {
            const queuedRead2 = this.queuedReads[i];
            if (queuedRead2.age < this.queuedReads[oldestIndex].age) {
              oldestIndex = i;
            }
          }
          const queuedRead = this.queuedReads[oldestIndex];
          const newWorker = this.createWorker(queuedRead.hole.start, queuedRead.hole.end, queuedRead.strictTarget);
          if (!newWorker) {
            return;
          }
          this.queuedReads.splice(oldestIndex, 1);
          newWorker.pendingSlices = queuedRead.pendingSlices;
          this.runWorker(newWorker);
        }
      });
    }
    /** Called by a worker when it has read some data. */
    supplyWorkerData(worker, bytes2) {
      assert(!worker.aborted);
      const start = worker.currentPos;
      const end = start + bytes2.length;
      this.insertIntoCache({
        start,
        end,
        bytes: bytes2,
        view: toDataView(bytes2),
        age: this.nextAge++
      });
      worker.currentPos += bytes2.length;
      if (worker.currentPos > worker.targetPos) {
        worker.targetPos = worker.currentPos;
        this.checkQueuedReadsAgainstWorker(worker);
      }
      for (let i = 0; i < worker.pendingSlices.length; i++) {
        const pendingSlice = worker.pendingSlices[i];
        const clampedStart = Math.max(start, pendingSlice.start);
        const clampedEnd = Math.min(end, pendingSlice.start + pendingSlice.bytes.length);
        if (clampedStart < clampedEnd) {
          pendingSlice.bytes.set(bytes2.subarray(clampedStart - start, clampedEnd - start), clampedStart - pendingSlice.start);
        }
        for (let j = 0; j < pendingSlice.holes.length; j++) {
          const hole = pendingSlice.holes[j];
          if (start <= hole.start && end > hole.start) {
            hole.start = end;
          }
          if (hole.end <= hole.start) {
            pendingSlice.holes.splice(j, 1);
            j--;
          }
        }
        if (pendingSlice.holes.length === 0) {
          pendingSlice.resolve(pendingSlice.bytes);
          worker.pendingSlices.splice(i, 1);
          i--;
        }
      }
      for (let i = 0; i < this.workers.length; i++) {
        const otherWorker = this.workers[i];
        if (worker === otherWorker || otherWorker.running) {
          continue;
        }
        if (closedIntervalsOverlap(start, end, otherWorker.currentPos, otherWorker.targetPos)) {
          this.workers.splice(i, 1);
          this.options.onIdleWorkerRemoved?.(otherWorker);
          i--;
        }
      }
    }
    supplyFileSize(size) {
      assert(this.fileSize === null);
      this.fileSize = size;
      for (const worker of this.workers) {
        worker.targetPos = Math.min(worker.targetPos, size);
        worker.strictTarget = true;
        for (let i = 0; i < worker.pendingSlices.length; i++) {
          const pendingSlice = worker.pendingSlices[i];
          for (const hole of pendingSlice.holes) {
            if (hole.end > size) {
              pendingSlice.resolve(null);
              worker.pendingSlices.splice(i, 1);
              i--;
              break;
            }
          }
        }
      }
      for (let i = 0; i < this.queuedReads.length; i++) {
        const queuedRead = this.queuedReads[i];
        for (let j = 0; j < queuedRead.pendingSlices.length; j++) {
          const slice = queuedRead.pendingSlices[j];
          if (slice.start + slice.bytes.length > size) {
            slice.resolve(null);
            queuedRead.pendingSlices.splice(j, 1);
            j--;
          }
        }
        if (queuedRead.hole.start >= size) {
          this.queuedReads.splice(i, 1);
          i--;
        } else {
          queuedRead.hole.end = Math.min(queuedRead.hole.end, size);
          queuedRead.strictTarget = true;
        }
      }
    }
    signalWorkerStoppedRunning(worker) {
      worker.running = false;
      if (!worker.aborted) {
        worker.pendingSlices.length = 0;
      }
    }
    /** Called when a worker reaches the end of the underlying data and must be cleaned up. */
    onWorkerFinished(worker) {
      const index = this.workers.indexOf(worker);
      assert(index !== -1);
      worker.running = false;
      this.workers.splice(index, 1);
      this.options.onIdleWorkerRemoved?.(worker);
      if (this.fileSize === null) {
        this.supplyFileSize(worker.currentPos);
      }
      for (const pendingSlice of worker.pendingSlices) {
        if (pendingSlice.start + pendingSlice.bytes.length > worker.currentPos) {
          pendingSlice.resolve(null);
        }
      }
    }
    insertIntoCache(entry) {
      if (this.options.maxCacheSize === 0) {
        return;
      }
      let insertionIndex = binarySearchLessOrEqual(this.cache, entry.start, (x) => x.start) + 1;
      if (insertionIndex > 0) {
        const previous = this.cache[insertionIndex - 1];
        if (previous.end >= entry.end) {
          return;
        }
        if (previous.end > entry.start) {
          const joined = new Uint8Array(entry.end - previous.start);
          joined.set(previous.bytes, 0);
          joined.set(entry.bytes, entry.start - previous.start);
          this.currentCacheSize += entry.end - previous.end;
          previous.bytes = joined;
          previous.view = toDataView(joined);
          previous.end = entry.end;
          insertionIndex--;
          entry = previous;
        } else {
          this.cache.splice(insertionIndex, 0, entry);
          this.currentCacheSize += entry.bytes.length;
        }
      } else {
        this.cache.splice(insertionIndex, 0, entry);
        this.currentCacheSize += entry.bytes.length;
      }
      for (let i = insertionIndex + 1; i < this.cache.length; i++) {
        const next = this.cache[i];
        if (entry.end <= next.start) {
          break;
        }
        if (entry.end >= next.end) {
          this.cache.splice(i, 1);
          this.currentCacheSize -= next.bytes.length;
          i--;
          continue;
        }
        const joined = new Uint8Array(next.end - entry.start);
        joined.set(entry.bytes, 0);
        joined.set(next.bytes, next.start - entry.start);
        this.currentCacheSize -= entry.end - next.start;
        entry.bytes = joined;
        entry.view = toDataView(joined);
        entry.end = next.end;
        this.cache.splice(i, 1);
        break;
      }
      while (this.currentCacheSize > this.options.maxCacheSize) {
        let oldestIndex = 0;
        let oldestEntry = this.cache[0];
        for (let i = 1; i < this.cache.length; i++) {
          const entry2 = this.cache[i];
          if (entry2.age < oldestEntry.age) {
            oldestIndex = i;
            oldestEntry = entry2;
          }
        }
        if (this.currentCacheSize - oldestEntry.bytes.length <= this.options.maxCacheSize) {
          break;
        }
        this.cache.splice(oldestIndex, 1);
        this.currentCacheSize -= oldestEntry.bytes.length;
      }
    }
    dispose() {
      for (const worker of this.workers) {
        for (const slice of worker.pendingSlices) {
          slice.reject(new InputDisposedError());
        }
        worker.pendingSlices.length = 0;
        worker.aborted = true;
        if (!worker.running) {
          this.options.onIdleWorkerRemoved?.(worker);
        }
      }
      for (const queuedRead of this.queuedReads) {
        for (const slice of queuedRead.pendingSlices) {
          slice.reject(new InputDisposedError());
        }
      }
      this.workers.length = 0;
      this.cache.length = 0;
      this.queuedReads.length = 0;
      this.disposed = true;
    }
  };
  var RangedSource = class extends Source {
    /** @internal */
    constructor(baseSource, offset, length) {
      super();
      this._ref = null;
      this._removeReadListener = null;
      if (baseSource._disposed) {
        throw new Error("Cannot create a slice of a disposed source.");
      }
      this._baseSource = baseSource;
      this._offset = offset;
      this._length = length ?? null;
    }
    /** @internal */
    _getFileSize() {
      if (this._length !== null) {
        return this._length;
      }
      const baseSize = this._baseSource._getFileSize();
      if (baseSize === void 0 || baseSize === null) {
        return baseSize;
      }
      return Math.max(baseSize - this._offset, 0);
    }
    /** @internal */
    _read(start, end, minReadPosition, maxReadPosition) {
      if (this._length !== null && end > this._length) {
        return null;
      }
      const baseSize = this._baseSource._getFileSize();
      const result = typeof baseSize === "number" && this._offset + end > baseSize ? null : this._baseSource._read(this._offset + start, this._offset + end, this._offset + minReadPosition, this._offset + Math.min(maxReadPosition, this._length ?? Infinity));
      const processResult = (result2) => {
        if (!result2) {
          if (this._length !== null) {
            const expectedLength = this._offset + this._length;
            throw new Error(`Underlying data too short, expected a length of at least ${expectedLength} bytes.`);
          }
          return null;
        }
        result2.offset -= this._offset;
        return result2;
      };
      if (isThenable(result)) {
        return result.then(processResult);
      } else {
        return processResult(result);
      }
    }
    /** @internal */
    _dispose() {
      this._ref?.free();
      this._removeReadListener?.();
    }
    ref() {
      if (!this._ref) {
        this._ref = this._baseSource.ref();
        this._removeReadListener = this._baseSource.on("read", ({ start, end }) => {
          const sliceStart = Math.max(start - this._offset, 0);
          const sliceEnd = Math.min(end - this._offset, this._length ?? Infinity);
          if (sliceStart < sliceEnd) {
            this._dispatchRead(sliceStart, sliceEnd);
          }
        });
      }
      return super.ref();
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/input-format.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var InputFormat = class {
    constructor() {
      this._isIsobmff = false;
    }
  };
  var IsobmffInputFormat = class extends InputFormat {
    constructor() {
      super(...arguments);
      this._isIsobmff = true;
    }
    /** @internal */
    async _getMajorBrand(input) {
      let slice = input._reader.requestSlice(0, 12);
      if (isThenable(slice))
        slice = await slice;
      if (!slice)
        return null;
      const size = readU32Be(slice);
      const fourCc = readAscii(slice, 4);
      if (fourCc !== "ftyp" && fourCc !== "styp") {
        return null;
      }
      if (size === 1) {
        let brandSlice = input._reader.requestSlice(16, 4);
        if (isThenable(brandSlice))
          brandSlice = await brandSlice;
        if (!brandSlice) {
          return null;
        }
        return readAscii(brandSlice, 4);
      }
      return readAscii(slice, 4);
    }
    /** @internal */
    _createDemuxer(input) {
      return new IsobmffDemuxer(input);
    }
    get supportsTimestampedMediaData() {
      return true;
    }
  };
  var Mp4InputFormat = class extends IsobmffInputFormat {
    /** @internal */
    async _getMatchPosition(input) {
      const majorBrand = await this._getMajorBrand(input);
      if (majorBrand !== null) {
        return majorBrand !== "qt  " ? 0 : null;
      }
      let pos = 0;
      for (let iter = 0; iter < 10; iter++) {
        let slice = input._reader.requestSlice(pos, 8);
        if (isThenable(slice))
          slice = await slice;
        if (!slice)
          return null;
        let size = readU32Be(slice);
        let headerSize = 8;
        if (size === 1) {
          let sizeExtensionSlice = input._reader.requestSlice(pos + 8, 8);
          if (isThenable(sizeExtensionSlice))
            sizeExtensionSlice = await sizeExtensionSlice;
          if (!sizeExtensionSlice)
            return null;
          size = readU64Be(sizeExtensionSlice);
          headerSize = 16;
        }
        if (size < headerSize) {
          return null;
        }
        const fourCc = readAscii(slice, 4);
        if (
          // Seen in HLS for example, or in normal files without an ftyp box
          fourCc === "moof" || fourCc === "sidx" || fourCc === "moov" || fourCc === "mdat"
        ) {
          return 0;
        } else if (fourCc === "emsg" || fourCc === "prft" || fourCc === "free" || fourCc === "skip" || fourCc === "wide") {
          pos += size;
        } else {
          return null;
        }
      }
      return null;
    }
    get name() {
      return "MP4";
    }
    get mimeType() {
      return "video/mp4";
    }
  };
  var MP4 = /* @__PURE__ */ new Mp4InputFormat();
  var validateInputFormatOptions = (options, prefix) => {
    if (!options || typeof options !== "object") {
      throw new TypeError(`${prefix}, when provided, must be an object.`);
    }
    if (options.isobmff !== void 0) {
      if (!options.isobmff || typeof options.isobmff !== "object") {
        throw new TypeError(`${prefix}.isobmff, when provided, must be an object.`);
      }
      if (options.isobmff.resolveKeyId !== void 0 && typeof options.isobmff.resolveKeyId !== "function") {
        throw new TypeError(`${prefix}.isobmff.resolveKeyId, when provided, must be a function.`);
      }
    }
    if (options.hls !== void 0) {
      if (!options.hls || typeof options.hls !== "object") {
        throw new TypeError(`${prefix}.hls, when provided, must be an object.`);
      }
      if (options.hls.offsetTimestampsByDateTime !== void 0 && typeof options.hls.offsetTimestampsByDateTime !== "boolean") {
        throw new TypeError(`${prefix}.hls.offsetTimestampsByDateTime, when provided, must be a boolean.`);
      }
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/custom-coder.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var customVideoDecoders = [];
  var customAudioDecoders = [];

  // ../../../node_modules/mediabunny/dist/modules/src/media-sink.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var validatePacketRetrievalOptions = (options) => {
    if (!options || typeof options !== "object") {
      throw new TypeError("options must be an object.");
    }
    if (options.metadataOnly !== void 0 && typeof options.metadataOnly !== "boolean") {
      throw new TypeError("options.metadataOnly, when defined, must be a boolean.");
    }
    if (options.verifyKeyPackets !== void 0 && typeof options.verifyKeyPackets !== "boolean") {
      throw new TypeError("options.verifyKeyPackets, when defined, must be a boolean.");
    }
    if (options.verifyKeyPackets && options.metadataOnly) {
      throw new TypeError("options.verifyKeyPackets and options.metadataOnly cannot be enabled together.");
    }
    if (options.skipLiveWait !== void 0 && typeof options.skipLiveWait !== "boolean") {
      throw new TypeError("options.skipLiveWait, when defined, must be a boolean.");
    }
  };
  var validateTimestamp = (timestamp) => {
    if (!isNumber(timestamp)) {
      throw new TypeError("timestamp must be a number.");
    }
  };
  var maybeFixPacketType = (track, promise, options) => {
    if (options.verifyKeyPackets) {
      return promise.then(async (packet) => {
        if (!packet || packet.type === "delta") {
          return packet;
        }
        const determinedType = await track.determinePacketType(packet);
        if (determinedType) {
          packet.type = determinedType;
        }
        return packet;
      });
    } else {
      return promise;
    }
  };
  var EncodedPacketSink = class {
    /** Creates a new {@link EncodedPacketSink} for the given {@link InputTrack}. */
    constructor(track) {
      if (!(track instanceof InputTrack)) {
        throw new TypeError("track must be an InputTrack.");
      }
      this._track = track;
    }
    /**
     * Retrieves the track's first packet (in decode order), or null if it has no packets. The first packet is very
     * likely to be a key packet, but it doesn't have to be.
     */
    async getFirstPacket(options = {}) {
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      return maybeFixPacketType(this._track, this._track._backing.getFirstPacket(options), options);
    }
    /** Retrieves the track's first key packet (in decode order), or null if it has no key packets. */
    async getFirstKeyPacket(options = {}) {
      validatePacketRetrievalOptions(options);
      const firstPacket = await this.getFirstPacket(options);
      if (!firstPacket) {
        return null;
      }
      if (firstPacket.type === "key") {
        return firstPacket;
      }
      return this.getNextKeyPacket(firstPacket, options);
    }
    /**
     * Retrieves the packet corresponding to the given timestamp, in seconds. More specifically, returns the last packet
     * (in presentation order) with a start timestamp less than or equal to the given timestamp. This method can be
     * used to retrieve a track's last packet using `getPacket(Infinity)`. The method returns null if the timestamp
     * is before the first packet in the track.
     *
     * @param timestamp - The timestamp used for retrieval, in seconds.
     */
    async getPacket(timestamp, options = {}) {
      validateTimestamp(timestamp);
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      return maybeFixPacketType(this._track, this._track._backing.getPacket(timestamp, options), options);
    }
    /**
     * Retrieves the packet following the given packet (in decode order), or null if the given packet is the
     * last packet.
     */
    async getNextPacket(packet, options = {}) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      return maybeFixPacketType(this._track, this._track._backing.getNextPacket(packet, options), options);
    }
    /**
     * Retrieves the key packet corresponding to the given timestamp, in seconds. More specifically, returns the last
     * key packet (in presentation order) with a start timestamp less than or equal to the given timestamp. A key packet
     * is a packet that doesn't require previous packets to be decoded. This method can be used to retrieve a track's
     * last key packet using `getKeyPacket(Infinity)`. The method returns null if the timestamp is before the first
     * key packet in the track.
     *
     * To ensure that the returned packet is guaranteed to be a real key frame, enable `options.verifyKeyPackets`.
     *
     * @param timestamp - The timestamp used for retrieval, in seconds.
     */
    async getKeyPacket(timestamp, options = {}) {
      validateTimestamp(timestamp);
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      if (!options.verifyKeyPackets) {
        return this._track._backing.getKeyPacket(timestamp, options);
      }
      let packet = await this._track._backing.getKeyPacket(timestamp, options);
      while (packet) {
        assert(packet.type === "key");
        const determinedType = await this._track.determinePacketType(packet);
        if (determinedType !== "delta") {
          return packet;
        }
        let step = 1 / await this._track.getTimeResolution();
        let previousPacket;
        while (true) {
          previousPacket = await this._track._backing.getKeyPacket(packet.timestamp - step, options);
          if (!previousPacket || previousPacket.timestamp < packet.timestamp) {
            break;
          }
          step *= 2;
        }
        packet = previousPacket;
      }
      return null;
    }
    /**
     * Retrieves the key packet following the given packet (in decode order), or null if the given packet is the last
     * key packet.
     *
     * To ensure that the returned packet is guaranteed to be a real key frame, enable `options.verifyKeyPackets`.
     */
    async getNextKeyPacket(packet, options = {}) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      if (!options.verifyKeyPackets) {
        return this._track._backing.getNextKeyPacket(packet, options);
      }
      let nextPacket = await this._track._backing.getNextKeyPacket(packet, options);
      while (nextPacket) {
        assert(nextPacket.type === "key");
        const determinedType = await this._track.determinePacketType(nextPacket);
        if (determinedType !== "delta") {
          return nextPacket;
        }
        nextPacket = await this._track._backing.getNextKeyPacket(nextPacket, options);
      }
      return null;
    }
    /**
     * Creates an async iterator that yields the packets in this track in decode order. To enable fast iteration, this
     * method will intelligently preload packets based on the speed of the consumer.
     *
     * @param startPacket - (optional) The packet from which iteration should begin. This packet will also be yielded.
     * @param endPacket - (optional) The packet at which iteration should end. This packet will _not_ be yielded.
     */
    packets(startPacket, endPacket, options = {}) {
      if (startPacket !== void 0 && !(startPacket instanceof EncodedPacket)) {
        throw new TypeError("startPacket must be an EncodedPacket.");
      }
      if (startPacket !== void 0 && startPacket.isMetadataOnly && !options?.metadataOnly) {
        throw new TypeError("startPacket can only be metadata-only if options.metadataOnly is enabled.");
      }
      if (endPacket !== void 0 && !(endPacket instanceof EncodedPacket)) {
        throw new TypeError("endPacket must be an EncodedPacket.");
      }
      validatePacketRetrievalOptions(options);
      if (this._track.input._disposed) {
        throw new InputDisposedError();
      }
      const packetQueue = [];
      let { promise: queueNotEmpty, resolve: onQueueNotEmpty } = promiseWithResolvers();
      let { promise: queueDequeue, resolve: onQueueDequeue } = promiseWithResolvers();
      let ended = false;
      let terminated = false;
      let outOfBandError = null;
      let hasOutOfBandError = false;
      const isQueueFull = () => {
        if (packetQueue.length >= 128) {
          return true;
        } else if (packetQueue.length < 8) {
          return false;
        }
        let minTimestamp = Infinity;
        let maxTimestamp = -Infinity;
        for (const packet of packetQueue) {
          minTimestamp = Math.min(minTimestamp, packet.timestamp);
          maxTimestamp = Math.max(maxTimestamp, packet.timestamp);
        }
        return maxTimestamp - minTimestamp >= 1;
      };
      (async () => {
        let packet = startPacket ?? await this.getFirstPacket(options);
        while (packet && !terminated && !this._track.input._disposed) {
          if (endPacket && packet.sequenceNumber >= endPacket?.sequenceNumber) {
            break;
          }
          if (isQueueFull()) {
            ({ promise: queueDequeue, resolve: onQueueDequeue } = promiseWithResolvers());
            await queueDequeue;
            continue;
          }
          packetQueue.push(packet);
          onQueueNotEmpty();
          ({ promise: queueNotEmpty, resolve: onQueueNotEmpty } = promiseWithResolvers());
          packet = await this.getNextPacket(packet, options);
        }
        ended = true;
        onQueueNotEmpty();
      })().catch((error) => {
        if (!hasOutOfBandError) {
          outOfBandError = error;
          hasOutOfBandError = true;
          onQueueNotEmpty();
        }
      });
      const track = this._track;
      return {
        async next() {
          while (true) {
            if (track.input._disposed) {
              throw new InputDisposedError();
            } else if (terminated) {
              return { value: void 0, done: true };
            } else if (hasOutOfBandError) {
              throw outOfBandError;
            } else if (packetQueue.length > 0) {
              const value = packetQueue.shift();
              onQueueDequeue();
              return { value, done: false };
            } else if (ended) {
              return { value: void 0, done: true };
            } else {
              await queueNotEmpty;
            }
          }
        },
        async return() {
          terminated = true;
          onQueueDequeue();
          onQueueNotEmpty();
          return { value: void 0, done: true };
        },
        async throw(error) {
          throw error;
        },
        [Symbol.asyncIterator]() {
          return this;
        }
      };
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/input-track.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var InputTrack = class _InputTrack {
    /** @internal */
    constructor(input, backing) {
      this.input = input;
      this._backing = backing;
    }
    /** Returns true if and only if this track is a video track. */
    isVideoTrack() {
      return this instanceof InputVideoTrack;
    }
    /** Returns true if and only if this track is an audio track. */
    isAudioTrack() {
      return this instanceof InputAudioTrack;
    }
    /**
     * The unique ID of this track in the input file, which is its 1-based index in the list of tracks returned by
     * {@link Input.getTracks}.
     */
    get id() {
      const backings = this.input._trackBackingsCache;
      assert(backings);
      const index = backings.indexOf(this._backing);
      assert(index !== -1);
      return index + 1;
    }
    /**
     * The 1-based index of this track among all tracks of the same type in the input file. For example, the first
     * video track has number 1, the second video track has number 2, and so on. The index refers to the order in
     * which the tracks are returned by {@link Input.getTracks}.
     */
    get number() {
      return this._backing.getNumber();
    }
    /**
     * Returns the identifier of the codec used internally by the container. It is not homogenized by Mediabunny
     * and depends entirely on the container format.
     *
     * This method can be used to determine the codec of a track in case Mediabunny doesn't know that codec.
     *
     * - For ISOBMFF files, this resolves to the name of the Sample Description Box (e.g. `'avc1'`).
     * - For Matroska files, this resolves to the value of the `CodecID` element.
     * - For WAVE files, this resolves to the value of the format tag in the `'fmt '` chunk.
     * - For ADTS files, this resolves to the `MPEG-4 Audio Object Type`.
     * - For MPEG-TS files, this resolves to the `streamType` value from the Program Map Table.
     * - In all other cases, this resolves to `null`.
     */
    async getInternalCodecId() {
      return this._backing.getInternalCodecId();
    }
    /**
     * See {@link InputTrack.getInternalCodecId}.
     * @deprecated Use {@link InputTrack.getInternalCodecId} instead.
     */
    get internalCodecId() {
      return requireSync(this._backing.getInternalCodecId(), "internalCodecId", "getInternalCodecId");
    }
    /**
     * Returns the ISO 639-2/T language code for this track. If the language is unknown, this resolves to `'und'`
     * (undetermined).
     */
    async getLanguageCode() {
      return this._backing.getLanguageCode();
    }
    /**
     * The ISO 639-2/T language code for this track. If the language is unknown, this field is `'und'` (undetermined).
     * @deprecated Use {@link InputTrack.getLanguageCode} instead.
     */
    get languageCode() {
      return requireSync(this._backing.getLanguageCode(), "languageCode", "getLanguageCode");
    }
    /** Returns the user-defined name for this track. */
    async getName() {
      return this._backing.getName();
    }
    /**
     * A user-defined name for this track.
     * @deprecated Use {@link InputTrack.getName} instead.
     */
    get name() {
      return requireSync(this._backing.getName(), "name", "getName");
    }
    /**
     * Returns a positive number x such that all timestamps and durations of all packets of this track are
     * integer multiples of 1/x.
     */
    async getTimeResolution() {
      return this._backing.getTimeResolution();
    }
    /**
     * A positive number x such that all timestamps and durations of all packets of this track are
     * integer multiples of 1/x.
     * @deprecated Use {@link InputTrack.getTimeResolution} instead.
     */
    get timeResolution() {
      return requireSync(this._backing.getTimeResolution(), "timeResolution", "getTimeResolution");
    }
    /**
     * Returns whether the timestamps of this track are relative to the Unix epoch (January 1, 1970 00:00:00 UTC).
     * When `true`, each timestamp maps to a definitive point in time.
     */
    async isRelativeToUnixEpoch() {
      return this._backing.isRelativeToUnixEpoch();
    }
    /**
     * Returns the Unix time (in seconds since January 1, 1970 00:00:00 UTC) that the given track timestamp (in seconds)
     * maps to, or `null` if there is no such mapping. This provides a piecewise-continuous mapping from this track's
     * timestamp space into wall-clock time. Such mapping exists, for example, for HLS playlists with
     * `#EXT-X-PROGRAM-DATE-TIME` tags present.
     *
     * This mapping can be available even when {@link InputTrack.isRelativeToUnixEpoch} is `false`, for example for HLS
     * streams with program date time information but with {@link HlsInputFormatOptions.offsetTimestampsByDateTime}
     * set to `false`.
     */
    async getUnixTimeForTimestamp(timestamp) {
      return this._backing.getUnixTimeForTimestamp(timestamp);
    }
    /**
     * Whether the track's timestamps can be mapped to Unix wall clock time via
     * {@link InputTrack.getUnixTimeForTimestamp}.
     */
    async hasUnixTimeMapping() {
      return await this._backing.getUnixTimeForTimestamp(await this.getFirstTimestamp()) !== null;
    }
    /** Returns the track's disposition, i.e. information about its intended usage. */
    async getDisposition() {
      return this._backing.getDisposition();
    }
    /**
     * The track's disposition, i.e. information about its intended usage.
     * @deprecated Use {@link InputTrack.getDisposition} instead.
     */
    get disposition() {
      return requireSync(this._backing.getDisposition(), "disposition", "getDisposition");
    }
    /**
     * Returns the peak bitrate of the track in bits per second, as specified in the track's metadata. This might not
     * match the actual media data's bitrate.
     */
    async getBitrate() {
      return this._backing.getBitrate();
    }
    /**
     * Returns the average bitrate of the track in bits per second, as specified in the track's metadata. This might
     * not match the actual media data's bitrate.
     */
    async getAverageBitrate() {
      return this._backing.getAverageBitrate();
    }
    /**
     * Returns the start timestamp of the first packet of this track, in seconds. While often near zero, this value
     * may be positive or even negative. A negative starting timestamp means the track's timing has been offset. Samples
     * with a negative timestamp should not be presented.
     *
     * Returns 0 if the track has no packets. Use {@link InputTrack.getFirstTimestampOrNull} to have it
     * return `null` instead.
     */
    async getFirstTimestamp() {
      return await this.getFirstTimestampOrNull() ?? 0;
    }
    /**
     * Like {@link InputTrack.getFirstTimestamp}, but returns `null` when the track has no packets.
     */
    async getFirstTimestampOrNull() {
      const firstPacket = await this._backing.getFirstPacket({ metadataOnly: true });
      return firstPacket?.timestamp ?? null;
    }
    /**
     * Returns the end timestamp of the last packet of this track, in seconds.
     *
     * By default, when the underlying media is live, this method will only resolve once the live stream ends. If you
     * want to query the current end timestamp of the stream, set {@link PacketRetrievalOptions.skipLiveWait} to `true`
     * in the options.
     *
     * Returns 0 if the track has no packets. Use {@link InputTrack.computeDurationOrNull} to have it
     * return `null` instead.
     */
    async computeDuration(options) {
      return await this.computeDurationOrNull(options) ?? 0;
    }
    /**
     * Like {@link InputTrack.computeDuration}, but returns `null` when the track has no packets.
     */
    async computeDurationOrNull(options) {
      const lastPacket = await this._backing.getPacket(Infinity, { metadataOnly: true, ...options });
      if (!lastPacket) {
        return null;
      }
      return roundToDivisor(lastPacket.timestamp + lastPacket.duration, await this.getTimeResolution());
    }
    /**
     * Gets the duration (end timestamp) in seconds of this track from metadata stored in the file. This value may be
     * approximate or diverge from the actual, precise duration returned by `.computeDuration()`, but compared to that
     * method, this method is cheaper. When the duration cannot be determined from the file metadata, `null`
     * is returned.
     *
     * By default, when the underlying media is live, this method will only resolve once the live stream
     * ends. If you want to query the current duration of the media, set
     * {@link DurationMetadataRequestOptions.skipLiveWait} to `true` in the options.
     */
    async getDurationFromMetadata(options = {}) {
      return this._backing.getDurationFromMetadata(options);
    }
    /**
     * Computes aggregate packet statistics for this track, such as average packet rate or bitrate.
     *
     * @param targetPacketCount - This optional parameter sets a target for how many packets this method must have
     * looked at before it can return early; this means, you can use it to aggregate only a subset (prefix) of all
     * packets. This is very useful for getting a great estimate of video frame rate without having to scan through the
     * entire file.
     *
     * By default, when the underlying media is live and `targetPacketCount` is not set, this method will only resolve
     * once the live stream ends. If you want to query the current packet statistics of the stream, set
     * {@link PacketRetrievalOptions.skipLiveWait} to `true` in the options.
     */
    async computePacketStats(targetPacketCount = Infinity, options) {
      const sink = new EncodedPacketSink(this);
      let startTimestamp = Infinity;
      let endTimestamp = -Infinity;
      let packetCount = 0;
      let totalPacketBytes = 0;
      for await (const packet of sink.packets(void 0, void 0, { metadataOnly: true, ...options })) {
        if (packetCount >= targetPacketCount && packet.timestamp >= endTimestamp && endTimestamp > startTimestamp) {
          break;
        }
        startTimestamp = Math.min(startTimestamp, packet.timestamp);
        endTimestamp = Math.max(endTimestamp, packet.timestamp + packet.duration);
        packetCount++;
        totalPacketBytes += packet.byteLength;
      }
      const timeSpan = endTimestamp - startTimestamp;
      return {
        packetCount,
        averagePacketRate: packetCount > 0 ? Number((packetCount / timeSpan).toPrecision(16)) : 0,
        averageBitrate: totalPacketBytes > 0 ? Number((8 * totalPacketBytes / timeSpan).toPrecision(16)) : 0
      };
    }
    /**
     * Whether or not this track is currently live, meaning the media's end is still unknown.
     *
     * The value returned by this method may change over time as the track stops being live. To keep track of the
     * track's live status, poll this method at the track's refresh interval
     * via {@link InputTrack.getLiveRefreshInterval}.
     */
    async isLive() {
      return await this._backing.getLiveRefreshInterval() !== null;
    }
    /**
     * Returns the track's live refresh interval in seconds, or `null` if the track is not live. This interval describes
     * the time it takes, on average, for new live media data to become available.
     */
    async getLiveRefreshInterval() {
      return this._backing.getLiveRefreshInterval();
    }
    /**
     * Returns `true` if this track can be paired with the given track. Two tracks being pairable means they can be
     * presented (displayed) together.
     *
     * Returns `false` if `other` equals `this`.
     */
    canBePairedWith(other) {
      if (!(other instanceof _InputTrack)) {
        throw new TypeError("other must be an InputTrack.");
      }
      if (this.input !== other.input || this === other) {
        return false;
      }
      return (this._backing.getPairingMask() & other._backing.getPairingMask()) !== 0n;
    }
    /**
     * Gets the list of other tracks that can be paired with this track. An optional query can be provided to narrow
     * down the results.
     */
    async getPairableTracks(query) {
      return this.input.getTracks(mergeInputTrackQueries({
        filter: (t) => t.canBePairedWith(this)
      }, query));
    }
    /**
     * Gets the list of other video tracks that can be paired with this track. An optional query can be provided to
     * narrow down the results.
     */
    async getPairableVideoTracks(query) {
      return this.input.getVideoTracks(mergeInputTrackQueries({
        filter: (t) => t.canBePairedWith(this)
      }, query));
    }
    /**
     * Gets the list of other audio tracks that can be paired with this track. An optional query can be provided to
     * narrow down the results.
     */
    async getPairableAudioTracks(query) {
      return this.input.getAudioTracks(mergeInputTrackQueries({
        filter: (t) => t.canBePairedWith(this)
      }, query));
    }
    /** Returns the primary track that can be paired with this track, optionally steered by the provided query. */
    async getPrimaryPairableVideoTrack(query) {
      return this.input.getPrimaryVideoTrack(mergeInputTrackQueries({
        filter: (t) => t.canBePairedWith(this)
      }, query));
    }
    /** Returns the primary track that can be paired with this track, optionally steered by the provided query. */
    async getPrimaryPairableAudioTrack(query) {
      return this.input.getPrimaryAudioTrack(mergeInputTrackQueries({
        filter: (t) => t.canBePairedWith(this)
      }, query));
    }
    /** Returns `true` if there is another track that can be paired with this track. */
    async hasPairableTrack(predicate) {
      predicate &&= toValidatedPredicate(predicate);
      const tracks = await this.input.getTracks();
      for (const track of tracks) {
        if (!this.canBePairedWith(track)) {
          continue;
        }
        if (!predicate || await predicate(track)) {
          return true;
        }
      }
      return false;
    }
    /** Returns `true` if there is a video track that can be paired with this track. */
    hasPairableVideoTrack(predicate) {
      predicate &&= toValidatedPredicate(predicate);
      return this.hasPairableTrack(async (x) => x.isVideoTrack() && (!predicate || await predicate(x)));
    }
    /** Returns `true` if there is an audio track that can be paired with this track. */
    hasPairableAudioTrack(predicate) {
      predicate &&= toValidatedPredicate(predicate);
      return this.hasPairableTrack(async (x) => x.isAudioTrack() && (!predicate || await predicate(x)));
    }
  };
  var requireSync = (value, getterName, asyncName) => {
    if (isThenable(value)) {
      throw new Error(`'${getterName}' is deprecated and not available synchronously for this track. Use the preferred '${asyncName}()' instead.`);
    }
    return value;
  };
  var toValidatedPredicate = (predicate) => {
    if (predicate !== void 0 && typeof predicate !== "function") {
      throw new TypeError("predicate, when provided, must be a function.");
    }
    return predicate ? (track) => {
      const handle = (result2) => {
        if (typeof result2 !== "boolean") {
          throw new TypeError("predicate must return or resolve to a boolean value.");
        }
        return result2;
      };
      const result = predicate(track);
      if (isThenable(result)) {
        return result.then(handle);
      }
      return handle(result);
    } : void 0;
  };
  var InputVideoTrack = class extends InputTrack {
    /** @internal */
    constructor(input, backing) {
      super(input, backing);
      this._pixelAspectRatioCache = null;
    }
    get type() {
      return "video";
    }
    /** The codec of the track's packets. */
    async getCodec() {
      return this._backing.getCodec();
    }
    /**
     * The codec of the track's packets.
     * @deprecated Use {@link InputVideoTrack.getCodec} instead.
     */
    get codec() {
      return requireSync(this._backing.getCodec(), "codec", "getCodec");
    }
    async hasOnlyKeyPackets() {
      return await this._backing.getHasOnlyKeyPackets?.() ?? await this._backing.getCodec() === "prores";
    }
    /** Returns the width in pixels of the track's coded samples, before any transformations or rotations. */
    async getCodedWidth() {
      return this._backing.getCodedWidth();
    }
    /**
     * The width in pixels of the track's coded samples, before any transformations or rotations.
     * @deprecated Use {@link InputVideoTrack.getCodedWidth} instead.
     */
    get codedWidth() {
      return requireSync(this._backing.getCodedWidth(), "codedWidth", "getCodedWidth");
    }
    /** Returns the height in pixels of the track's coded samples, before any transformations or rotations. */
    async getCodedHeight() {
      return this._backing.getCodedHeight();
    }
    /**
     * The height in pixels of the track's coded samples, before any transformations or rotations.
     * @deprecated Use {@link InputVideoTrack.getCodedHeight} instead.
     */
    get codedHeight() {
      return requireSync(this._backing.getCodedHeight(), "codedHeight", "getCodedHeight");
    }
    /**
     * Returns the row-major 3x3 affine transformation matrix that is used to transform the raw video frames before they
     * are displayed. The raw frames are assumed to be placed with their top-left corner at the origin (0,0).
     *
     * Usually, this matrix models a rotation and a flip. Depending on the file, it may also contain a translation
     * component. When displaying video, you should typically ignore the translation component and display the center of
     * the transformed frame in the center of the viewport.
     */
    async getTransformationMatrix() {
      return this._backing.getTransformationMatrix();
    }
    /**
     * Returns the angle in degrees by which the track's frames should be rotated (clockwise). The rotation is
     * applied before flipping.
     */
    async getRotation() {
      return extractRotationFromMatrix(await this._backing.getTransformationMatrix());
    }
    /**
     * The angle in degrees by which the track's frames should be rotated (clockwise).
     * @deprecated Use {@link InputVideoTrack.getRotation} instead.
     */
    get rotation() {
      return extractRotationFromMatrix(requireSync(this._backing.getTransformationMatrix(), "rotation", "getRotation"));
    }
    /**
     * Returns whether the track's frames should be flipped horizontally (about the vertical axis), after rotation.
     */
    async getFlip() {
      return matrixIsFlipped(await this._backing.getTransformationMatrix());
    }
    /**
     * Returns the width of the track's frames in square pixels, adjusted for pixel aspect ratio but before rotation.
     */
    async getSquarePixelWidth() {
      return this._backing.getSquarePixelWidth();
    }
    /**
     * The width of the track's frames in square pixels, adjusted for pixel aspect ratio but before rotation.
     * @deprecated Use {@link InputVideoTrack.getSquarePixelWidth} instead.
     */
    get squarePixelWidth() {
      return requireSync(this._backing.getSquarePixelWidth(), "squarePixelWidth", "getSquarePixelWidth");
    }
    /**
     * Returns the height of the track's frames in square pixels, adjusted for pixel aspect ratio but before rotation.
     */
    async getSquarePixelHeight() {
      return this._backing.getSquarePixelHeight();
    }
    /**
     * The height of the track's frames in square pixels, adjusted for pixel aspect ratio but before rotation.
     * @deprecated Use {@link InputVideoTrack.getSquarePixelHeight} instead.
     */
    get squarePixelHeight() {
      return requireSync(this._backing.getSquarePixelHeight(), "squarePixelHeight", "getSquarePixelHeight");
    }
    /**
     * Returns the pixel aspect ratio of the track's frames as a rational number in its reduced form. Most videos use
     * square pixels (1:1).
     */
    async getPixelAspectRatio() {
      return this._pixelAspectRatioCache ??= toPixelAspectRatio(await this.getSquarePixelWidth() * await this.getCodedHeight(), await this.getSquarePixelHeight() * await this.getCodedWidth());
    }
    /**
     * The pixel aspect ratio of the track's frames, as a rational number in its reduced form. Most videos use
     * square pixels (1:1).
     * @deprecated Use {@link InputVideoTrack.getPixelAspectRatio} instead.
     */
    get pixelAspectRatio() {
      return this._pixelAspectRatioCache ??= toPixelAspectRatio(requireSync(this._backing.getSquarePixelWidth(), "pixelAspectRatio", "getPixelAspectRatio") * requireSync(this._backing.getCodedHeight(), "pixelAspectRatio", "getPixelAspectRatio"), requireSync(this._backing.getSquarePixelHeight(), "pixelAspectRatio", "getPixelAspectRatio") * requireSync(this._backing.getCodedWidth(), "pixelAspectRatio", "getPixelAspectRatio"));
    }
    /** Returns the display width of the track's frames in pixels, after aspect ratio adjustment and rotation. */
    async getDisplayWidth() {
      const metadata = await this._backing.getMetadataDisplayWidth?.();
      if (metadata != null) {
        return metadata;
      }
      const rotation = await this.getRotation();
      return rotation % 180 === 0 ? this.getSquarePixelWidth() : this.getSquarePixelHeight();
    }
    /**
     * The display width of the track's frames in pixels, after aspect ratio adjustment and rotation.
     * @deprecated Use {@link InputVideoTrack.getDisplayWidth} instead.
     */
    get displayWidth() {
      const metadataRaw = this._backing.getMetadataDisplayWidth?.();
      if (metadataRaw !== void 0) {
        const metadata = requireSync(metadataRaw, "displayWidth", "getDisplayWidth");
        if (metadata !== null) {
          return metadata;
        }
      }
      const rotation = extractRotationFromMatrix(requireSync(this._backing.getTransformationMatrix(), "displayWidth", "getDisplayWidth"));
      const value = rotation % 180 === 0 ? this._backing.getSquarePixelWidth() : this._backing.getSquarePixelHeight();
      return requireSync(value, "displayWidth", "getDisplayWidth");
    }
    /** Returns the display height of the track's frames in pixels, after aspect ratio adjustment and rotation. */
    async getDisplayHeight() {
      const metadata = await this._backing.getMetadataDisplayHeight?.();
      if (metadata != null) {
        return metadata;
      }
      const rotation = await this.getRotation();
      return rotation % 180 === 0 ? this.getSquarePixelHeight() : this.getSquarePixelWidth();
    }
    /**
     * The display height of the track's frames in pixels, after aspect ratio adjustment and rotation.
     * @deprecated Use {@link InputVideoTrack.getDisplayHeight} instead.
     */
    get displayHeight() {
      const metadataRaw = this._backing.getMetadataDisplayHeight?.();
      if (metadataRaw !== void 0) {
        const metadata = requireSync(metadataRaw, "displayHeight", "getDisplayHeight");
        if (metadata !== null) {
          return metadata;
        }
      }
      const rotation = extractRotationFromMatrix(requireSync(this._backing.getTransformationMatrix(), "displayHeight", "getDisplayHeight"));
      const value = rotation % 180 === 0 ? this._backing.getSquarePixelHeight() : this._backing.getSquarePixelWidth();
      return requireSync(value, "displayHeight", "getDisplayHeight");
    }
    /** Returns the color space of the track's samples. */
    async getColorSpace() {
      return this._backing.getColorSpace();
    }
    /** If this method returns true, the track's samples use a high dynamic range (HDR). */
    async hasHighDynamicRange() {
      const colorSpace = await this._backing.getColorSpace();
      return colorSpace.transfer === "pq" || colorSpace.transfer === "hlg";
    }
    /** Checks if this track may contain transparent samples with alpha data. */
    async canBeTransparent() {
      return this._backing.canBeTransparent();
    }
    /**
     * Returns the [decoder configuration](https://www.w3.org/TR/webcodecs/#video-decoder-config) for decoding the
     * track's packets using a [`VideoDecoder`](https://developer.mozilla.org/en-US/docs/Web/API/VideoDecoder). Returns
     * null if the track's codec is unknown.
     */
    async getDecoderConfig() {
      return this._backing.getDecoderConfig();
    }
    async getCodecParameterString() {
      const fromMetadata = await this._backing.getMetadataCodecParameterString?.();
      if (fromMetadata != null) {
        return fromMetadata;
      }
      const decoderConfig = await this._backing.getDecoderConfig();
      return decoderConfig?.codec ?? null;
    }
    async canDecode() {
      try {
        const decoderConfig = await this._backing.getDecoderConfig();
        if (!decoderConfig) {
          return false;
        }
        const codec = await this._backing.getCodec();
        assert(codec !== null);
        if (customVideoDecoders.some((x) => x.supports(codec, decoderConfig))) {
          return true;
        }
        if (typeof VideoDecoder === "undefined") {
          return false;
        }
        const support = await VideoDecoder.isConfigSupported(decoderConfig);
        return support.supported === true;
      } catch (error) {
        Logging._error("Error during decodability check:", error);
        return false;
      }
    }
    async determinePacketType(packet) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      if (packet.isMetadataOnly) {
        throw new TypeError("packet must not be metadata-only to determine its type.");
      }
      const codec = await this.getCodec();
      if (codec === null) {
        return null;
      }
      const decoderConfig = await this.getDecoderConfig();
      assert(decoderConfig);
      return determineVideoPacketType(codec, decoderConfig, packet.data);
    }
    /**
     * Computes frame rate metrics for this video track, i.e. estimates the video's frame rate. Frame rate is never
     * determined from file metadata (which is unreliable) but is always deduced directly from the actual frame
     * timestamps.
     */
    async computeFrameRateMetrics(options = {}) {
      if (!options || typeof options !== "object") {
        throw new TypeError("options must be an object.");
      }
      if (options.targetPacketCount !== void 0 && (!isNumber(options.targetPacketCount) || options.targetPacketCount < 0)) {
        throw new TypeError("options.targetPacketCount must be a non-negative number.");
      }
      const timeResolution = await this.getTimeResolution();
      const targetPacketCount = options.targetPacketCount ?? 256;
      const sink = new EncodedPacketSink(this);
      const timestamps = [];
      let maxTimestamp = -Infinity;
      let probedPacketCount = 0;
      for await (const packet of sink.packets(void 0, void 0, { metadataOnly: true })) {
        if (timestamps.length >= targetPacketCount && packet.timestamp >= maxTimestamp) {
          break;
        }
        timestamps.push(packet.timestamp);
        maxTimestamp = Math.max(maxTimestamp, packet.timestamp);
        probedPacketCount++;
      }
      const ticks = new Float64Array(timestamps.length);
      for (let i = 0; i < timestamps.length; i++) {
        ticks[i] = Math.round(timestamps[i] * timeResolution);
      }
      ticks.sort();
      let n = 1;
      for (let i = 1; i < ticks.length; i++) {
        if (ticks[i] !== ticks[n - 1]) {
          ticks[n++] = ticks[i];
        }
      }
      if (n < 2) {
        return {
          underlyingFrameRate: null,
          bestGuessFrameRate: timeResolution,
          minFrameRate: timeResolution,
          maxFrameRate: timeResolution,
          averageFrameRate: timeResolution,
          medianFrameRate: timeResolution,
          frameRateIsConstant: true,
          probedPacketCount
        };
      }
      const activeTicks = ticks.subarray(0, n);
      const underlyingFrameRate = findUnderlyingFrameRate(activeTicks, timeResolution);
      const unitRate = underlyingFrameRate ?? timeResolution;
      const ticksPerFrame = underlyingFrameRate !== null ? timeResolution / underlyingFrameRate : null;
      const histogram = /* @__PURE__ */ new Map();
      let minDifference = Infinity;
      let maxDifference = -Infinity;
      let totalDifference = 0;
      for (let i = 1; i < n; i++) {
        const tickDifference = activeTicks[i] - activeTicks[i - 1];
        const difference = ticksPerFrame !== null ? Math.max(1, Math.round(tickDifference / ticksPerFrame)) : tickDifference;
        histogram.set(difference, (histogram.get(difference) ?? 0) + 1);
        minDifference = Math.min(minDifference, difference);
        maxDifference = Math.max(maxDifference, difference);
        totalDifference += difference;
      }
      const differenceCount = n - 1;
      const sortedDifferences = [...histogram.keys()].sort((a, b) => a - b);
      const middleA = differenceCount - 1 >> 1;
      const middleB = differenceCount >> 1;
      let medianDifferenceA = 0;
      let medianDifferenceB = 0;
      let cumulativeCount = 0;
      for (const difference of sortedDifferences) {
        cumulativeCount += histogram.get(difference);
        if (medianDifferenceA === 0 && cumulativeCount > middleA) {
          medianDifferenceA = difference;
        }
        if (cumulativeCount > middleB) {
          medianDifferenceB = difference;
          break;
        }
      }
      const medianFrameRate = (unitRate / medianDifferenceA + unitRate / medianDifferenceB) / 2;
      return {
        underlyingFrameRate,
        bestGuessFrameRate: underlyingFrameRate !== null ? underlyingFrameRate : getBestGuessFrameRate(medianFrameRate),
        minFrameRate: unitRate / maxDifference,
        maxFrameRate: unitRate / minDifference,
        averageFrameRate: unitRate * differenceCount / totalDifference,
        medianFrameRate,
        frameRateIsConstant: underlyingFrameRate !== null && minDifference === 1 && maxDifference === 1,
        probedPacketCount
      };
    }
  };
  var toPixelAspectRatio = (num, den) => {
    if (num === 0 || den === 0) {
      return { num: 1, den: 1 };
    }
    return simplifyRational({ num, den });
  };
  var InputAudioTrack = class extends InputTrack {
    /** @internal */
    constructor(input, backing) {
      super(input, backing);
    }
    get type() {
      return "audio";
    }
    /** The codec of the track's packets. */
    async getCodec() {
      return this._backing.getCodec();
    }
    /**
     * The codec of the track's packets.
     * @deprecated Use {@link InputAudioTrack.getCodec} instead.
     */
    get codec() {
      return requireSync(this._backing.getCodec(), "codec", "getCodec");
    }
    async hasOnlyKeyPackets() {
      const codec = await this._backing.getCodec();
      return await this._backing.getHasOnlyKeyPackets?.() ?? (codec === null || !AUDIO_CODECS_WITH_DELTA_PACKETS.includes(codec));
    }
    /** Returns the number of audio channels in the track. */
    async getNumberOfChannels() {
      return this._backing.getNumberOfChannels();
    }
    /**
     * The number of audio channels in the track.
     * @deprecated Use {@link InputAudioTrack.getNumberOfChannels} instead.
     */
    get numberOfChannels() {
      return requireSync(this._backing.getNumberOfChannels(), "numberOfChannels", "getNumberOfChannels");
    }
    /** Returns the track's audio sample rate in hertz. */
    async getSampleRate() {
      return this._backing.getSampleRate();
    }
    /**
     * The track's audio sample rate in hertz.
     * @deprecated Use {@link InputAudioTrack.getSampleRate} instead.
     */
    get sampleRate() {
      return requireSync(this._backing.getSampleRate(), "sampleRate", "getSampleRate");
    }
    /**
     * Returns the [decoder configuration](https://www.w3.org/TR/webcodecs/#audio-decoder-config) for decoding the
     * track's packets using an [`AudioDecoder`](https://developer.mozilla.org/en-US/docs/Web/API/AudioDecoder). Returns
     * null if the track's codec is unknown.
     */
    async getDecoderConfig() {
      return this._backing.getDecoderConfig();
    }
    async getCodecParameterString() {
      const fromMetadata = await this._backing.getMetadataCodecParameterString?.();
      if (fromMetadata != null) {
        return fromMetadata;
      }
      const decoderConfig = await this._backing.getDecoderConfig();
      return decoderConfig?.codec ?? null;
    }
    /**
     * Returns the decoder pre-roll duration for this track. It specifies how far ahead of any given timestamp,
     * in seconds, decoding must start so that the audio at that timestamp comes out correctly and the codec state has
     * properly converged. Returns `null` if the track's codec is unknown.
     */
    async getPreRollDuration() {
      const codec = await this._backing.getCodec();
      if (codec === null) {
        return null;
      }
      const decoderConfig = await this._backing.getDecoderConfig();
      assert(decoderConfig);
      return getAudioPreRollDuration(codec, decoderConfig);
    }
    async canDecode() {
      try {
        const decoderConfig = await this._backing.getDecoderConfig();
        if (!decoderConfig) {
          return false;
        }
        const codec = await this._backing.getCodec();
        assert(codec !== null);
        if (customAudioDecoders.some((x) => x.supports(codec, decoderConfig))) {
          return true;
        }
        if (PCM_AUDIO_CODECS.includes(decoderConfig.codec)) {
          return true;
        } else {
          if (typeof AudioDecoder === "undefined") {
            return false;
          }
          const support = await AudioDecoder.isConfigSupported(decoderConfig);
          return support.supported === true;
        }
      } catch (error) {
        Logging._error("Error during decodability check:", error);
        return false;
      }
    }
    async determinePacketType(packet) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      if (packet.isMetadataOnly) {
        throw new TypeError("packet must not be metadata-only to determine its type.");
      }
      const codec = await this.getCodec();
      if (codec === null) {
        return null;
      }
      return determineAudioPacketType(codec, packet.data);
    }
  };
  var desc = (value) => {
    return -(value ?? -Infinity);
  };
  var prefer = (value) => {
    return -value;
  };
  var toValidatedInputTrackQuery = (query) => {
    if (typeof query !== "object" || !query) {
      throw new TypeError("query must be an object.");
    }
    if (query.filter !== void 0 && typeof query.filter !== "function") {
      throw new TypeError("query.filter, when provided, must be a function.");
    }
    if (query.sortBy !== void 0 && typeof query.sortBy !== "function") {
      throw new TypeError("query.sortBy, when provided, must be a function.");
    }
    return {
      filter: query.filter ? (track) => {
        const handle = (bool) => {
          if (typeof bool !== "boolean") {
            throw new TypeError("query.filter must return or resolve to a boolean.");
          }
          return bool;
        };
        const result = query.filter(track);
        if (isThenable(result)) {
          return result.then(handle);
        } else {
          return handle(result);
        }
      } : void 0,
      sortBy: query.sortBy ? (track) => {
        const handle = (value) => {
          if (typeof value !== "number" && (!Array.isArray(value) || !value.every((x) => typeof x === "number"))) {
            throw new TypeError("query.sortBy must return or resolve to a number or an array of numbers.");
          }
          return value;
        };
        const result = query.sortBy(track);
        if (isThenable(result)) {
          return result.then(handle);
        } else {
          return handle(result);
        }
      } : void 0
    };
  };
  var mergeInputTrackQueries = (queryA, queryB) => {
    return {
      filter: queryA?.filter || queryB?.filter ? (track) => {
        const resultA = queryA?.filter?.(track) ?? true;
        const handleResultA = (resultA2) => {
          if (resultA2 === false) {
            return false;
          }
          return queryB?.filter?.(track) ?? true;
        };
        if (isThenable(resultA)) {
          return resultA.then(handleResultA);
        } else {
          return handleResultA(resultA);
        }
      } : void 0,
      sortBy: queryA?.sortBy || queryB?.sortBy ? (track) => {
        const resultA = queryA?.sortBy?.(track) ?? [];
        const resultB = queryB?.sortBy?.(track) ?? [];
        const join = (resultA2, resultB2) => {
          return [
            ...Array.isArray(resultA2) ? resultA2 : [resultA2],
            ...Array.isArray(resultB2) ? resultB2 : [resultB2]
          ];
        };
        if (isThenable(resultA) || isThenable(resultB)) {
          return Promise.all([resultA, resultB]).then(([resultA2, resultB2]) => {
            return join(resultA2, resultB2);
          });
        } else {
          return join(resultA, resultB);
        }
      } : void 0
    };
  };
  var queryInputTracks = async (tracks, query) => {
    let matched = tracks;
    if (query?.filter) {
      const filterMatches = tracks.map((t) => query.filter(t));
      const hasAsyncFilter = filterMatches.some((x) => isThenable(x));
      if (hasAsyncFilter) {
        const resolvedFilterMatches = await Promise.all(filterMatches);
        matched = tracks.filter((_, i) => resolvedFilterMatches[i]);
      } else {
        matched = tracks.filter((_, i) => filterMatches[i]);
      }
    }
    if (!query?.sortBy) {
      return matched;
    }
    const sortValues = matched.map((t) => query.sortBy(t));
    const hasAsyncSort = sortValues.some((x) => isThenable(x));
    const resolvedSortValues = hasAsyncSort ? await Promise.all(sortValues) : sortValues;
    return matched.map((track, i) => ({ track, sortValue: resolvedSortValues[i] })).sort((a, b) => {
      const aValues = Array.isArray(a.sortValue) ? a.sortValue : [a.sortValue];
      const bValues = Array.isArray(b.sortValue) ? b.sortValue : [b.sortValue];
      const maxLength = Math.max(aValues.length, bValues.length);
      for (let i = 0; i < maxLength; i++) {
        const aValue = aValues[i] ?? 0;
        const bValue = bValues[i] ?? 0;
        if (aValue === bValue) {
          continue;
        }
        return aValue - bValue;
      }
      return 0;
    }).map((x) => x.track);
  };
  var findUnderlyingFrameRate = (ticks, resolution) => {
    const MAX_DENOMINATOR = 1e6;
    const MIN_INLIER_RATIO = 0.98;
    const DELTA_TOLERANCE = 1 + 1e-9;
    const MAX_EFFECTIVE_FRAME_SPAN = 1e3;
    const KNOWN_FRAME_RATES = [
      12,
      15,
      20,
      24e3 / 1001,
      24,
      25,
      3e4 / 1001,
      30,
      48,
      50,
      6e4 / 1001,
      60,
      100,
      12e4 / 1001,
      120,
      144,
      240
    ];
    if (ticks.length < 2) {
      return null;
    }
    const gaps = new Float64Array(ticks.length - 1);
    for (let i = 1; i < ticks.length; i++) {
      const gap = ticks[i] - ticks[i - 1];
      if (!(gap > 0)) {
        return null;
      }
      gaps[i - 1] = gap;
    }
    const sortedGaps = gaps.slice();
    sortedGaps.sort();
    let period = sortedGaps[Math.floor(sortedGaps.length * 0.05)];
    let periodUncertainty = 1;
    for (let iteration = 0; iteration < 6; iteration++) {
      let totalTicks2 = 0;
      let totalFrames2 = 0;
      for (const gap of gaps) {
        const multiple = Math.max(1, Math.round(gap / period));
        if (Math.abs(gap - multiple * period) >= DELTA_TOLERANCE + multiple * periodUncertainty) {
          continue;
        }
        totalTicks2 += gap;
        totalFrames2 += multiple;
      }
      if (totalFrames2 === 0) {
        return null;
      }
      const refinedPeriod = totalTicks2 / totalFrames2;
      periodUncertainty = 1 / Math.min(totalFrames2, MAX_EFFECTIVE_FRAME_SPAN);
      if (Math.abs(refinedPeriod - period) <= 1e-12 * Math.max(1, period)) {
        period = refinedPeriod;
        break;
      }
      period = refinedPeriod;
    }
    let inlierCount = 0;
    let totalTicks = 0;
    let totalFrames = 0;
    for (const gap of gaps) {
      const multiple = Math.max(1, Math.round(gap / period));
      if (Math.abs(gap - multiple * period) >= DELTA_TOLERANCE + multiple * periodUncertainty) {
        continue;
      }
      inlierCount++;
      totalTicks += gap;
      totalFrames += multiple;
    }
    if (inlierCount / gaps.length < MIN_INLIER_RATIO) {
      return null;
    }
    period = totalTicks / totalFrames;
    const uncertainty = 1 / Math.min(totalFrames, MAX_EFFECTIVE_FRAME_SPAN);
    const periodLo = Math.max(Number.EPSILON, period - uncertainty);
    const periodHi = period + uncertainty;
    const fpsLo = resolution / periodHi;
    const fpsHi = resolution / periodLo;
    const fittedFps = resolution / period;
    let fps = null;
    let bestKnownError = Infinity;
    for (const candidate of KNOWN_FRAME_RATES) {
      if (candidate < fpsLo || candidate > fpsHi) {
        continue;
      }
      const error = Math.abs(candidate / fittedFps - 1);
      if (error < bestKnownError) {
        fps = candidate;
        bestKnownError = error;
      }
    }
    if (fps === null) {
      const periodFraction = simplestFractionBetween(periodLo, periodHi, MAX_DENOMINATOR);
      const fpsFraction = simplestFractionBetween(fpsLo, fpsHi, MAX_DENOMINATOR);
      if (fpsFraction && (!periodFraction || fpsFraction.den < periodFraction.den || fpsFraction.den === periodFraction.den && fpsFraction.num <= periodFraction.num)) {
        fps = fpsFraction.num / fpsFraction.den;
      } else if (periodFraction) {
        fps = resolution * periodFraction.den / periodFraction.num;
      } else {
        return null;
      }
    }
    const finalPeriod = resolution / fps;
    let finalInlierCount = 0;
    for (const gap of gaps) {
      const multiple = Math.max(1, Math.round(gap / finalPeriod));
      if (Math.abs(gap - multiple * finalPeriod) < DELTA_TOLERANCE) {
        finalInlierCount++;
      }
    }
    if (finalInlierCount / gaps.length < MIN_INLIER_RATIO) {
      return null;
    }
    return fps;
  };
  var simplestFractionBetween = (lo, hi, maxDenominator) => {
    for (let den = 1; den <= maxDenominator; den++) {
      const num = Math.floor(lo * den) + 1;
      if (num / den < hi) {
        return simplifyRational({ num, den });
      }
    }
    return null;
  };
  var getBestGuessFrameRate = (frameRate) => {
    const SPECIAL_FRAME_RATES = [
      24 / 1.001,
      30 / 1.001,
      60 / 1.001,
      120 / 1.001
    ];
    const COMMON_FRAME_RATES = [
      12,
      15,
      20,
      24,
      25,
      30,
      48,
      50,
      60,
      100,
      120,
      144,
      240
    ];
    const SPECIAL_TOLERANCE = 5e-4;
    const COMMON_TOLERANCE = 0.025;
    for (const candidate of SPECIAL_FRAME_RATES) {
      if (Math.abs(candidate / frameRate - 1) <= SPECIAL_TOLERANCE) {
        return candidate;
      }
    }
    let best = frameRate;
    let bestError = Infinity;
    for (const candidate of COMMON_FRAME_RATES) {
      const error = Math.abs(candidate / frameRate - 1);
      if (error <= COMMON_TOLERANCE && error < bestError) {
        best = candidate;
        bestError = error;
      }
    }
    return best;
  };

  // ../../../node_modules/mediabunny/dist/modules/src/input.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  polyfillSymbolDispose();
  var DEFAULT_SOURCE_CACHE_GROUP = 1;
  var Input = class _Input extends EventEmitter {
    /** True if the input has been disposed. */
    get disposed() {
      return this._disposed;
    }
    /**
     * Creates a new input file from the specified options. No reading operations will be performed until methods are
     * called on this instance.
     */
    constructor(options) {
      super();
      this._demuxerPromise = null;
      this._format = null;
      this._trackBackingsCache = null;
      this._backingToTrack = /* @__PURE__ */ new Map();
      this._disposed = false;
      this._disposeCallbacks = /* @__PURE__ */ new Set();
      this._nextSourceCacheAge = 0;
      this._sourceRefs = [];
      this._sourceCache = [];
      this._sourceCachePromises = [];
      this._onFormatDetermined = null;
      if (!options || typeof options !== "object") {
        throw new TypeError("options must be an object.");
      }
      if (!Array.isArray(options.formats) || options.formats.some((x) => !(x instanceof InputFormat))) {
        throw new TypeError("options.formats must be an array of InputFormat.");
      }
      if (!(options.source instanceof Source || options.source instanceof SourceRef)) {
        throw new TypeError("options.source must be a Source or SourceRef.");
      }
      if (options.source instanceof Source && options.source._disposed) {
        throw new TypeError("options.source must not be a disposed Source.");
      }
      if (options.initInput !== void 0 && !(options.initInput instanceof _Input)) {
        throw new TypeError("options.initInput, when provided, must be an Input.");
      }
      if (options.formatOptions !== void 0) {
        validateInputFormatOptions(options.formatOptions, "formatOptions");
      }
      this._formats = options.formats;
      this._initInput = options.initInput ?? null;
      this._formatOptions = options.formatOptions ?? {};
      if (options.source instanceof Source) {
        this._rootRef = options.source.ref();
      } else {
        this._rootRef = options.source;
      }
      this._sourceRefs.push(this._rootRef);
    }
    /** @internal */
    get _rootSource() {
      if (this._disposed) {
        throw new InputDisposedError();
      }
      return this._rootRef.source;
    }
    /** @internal */
    async _getSourceUncached(request) {
      assert(this._rootSource instanceof PathedSource);
      const ref = await this._rootSource._resolveRequest(request);
      this._emit("source", { source: ref.source, request, isRoot: request.isRoot });
      return ref;
    }
    /** @internal */
    _getSourceCached(request, cacheGroup = DEFAULT_SOURCE_CACHE_GROUP) {
      const cachedEntry = this._sourceCache.find((x) => x.cacheGroup === cacheGroup && sourceRequestsAreEqual(x.request, request));
      if (cachedEntry) {
        cachedEntry.age = this._nextSourceCacheAge++;
        return Promise.resolve(cachedEntry.sourceRef.source.ref());
      }
      const cachedPromiseEntry = this._sourceCachePromises.find((x) => x.cacheGroup === cacheGroup && sourceRequestsAreEqual(x.request, request));
      if (cachedPromiseEntry) {
        return cachedPromiseEntry.promise.then((x) => x.sourceRef.source.ref());
      }
      const promise = (async () => {
        let sourceRef;
        try {
          sourceRef = await this._getSourceUncached(request);
        } finally {
          const promiseIndex = this._sourceCachePromises.findIndex((x) => x.request === request);
          assert(promiseIndex !== -1);
          this._sourceCachePromises.splice(promiseIndex, 1);
        }
        if (this._disposed) {
          sourceRef.free();
          throw new InputDisposedError();
        }
        const MAX_SOURCE_CACHE_SIZE = 4;
        const count = arrayCount(this._sourceCache, (x) => x.cacheGroup === cacheGroup && x.sourceRef.source._refCount === 1);
        if (count >= MAX_SOURCE_CACHE_SIZE) {
          const minAgeIndex = arrayArgmin(this._sourceCache, (x) => x.cacheGroup === cacheGroup && x.sourceRef.source._refCount === 1 ? x.age : Infinity);
          assert(minAgeIndex !== -1);
          const entry = this._sourceCache[minAgeIndex];
          this._sourceCache.splice(minAgeIndex, 1);
          entry.sourceRef.free();
          removeItem(this._sourceRefs, entry.sourceRef);
        }
        this._sourceRefs.push(sourceRef);
        const cacheEntry = {
          request,
          sourceRef,
          age: this._nextSourceCacheAge++,
          cacheGroup
        };
        return cacheEntry;
      })();
      this._sourceCachePromises.push({
        request,
        cacheGroup,
        promise
      });
      return promise.then((entry) => {
        const ref = entry.sourceRef.source.ref();
        this._sourceCache.push(entry);
        return ref;
      });
    }
    /** @internal */
    _getDemuxer() {
      return this._demuxerPromise ??= (async () => {
        this._reader = new Reader(this._rootSource);
        this._emit("source", { source: this._rootSource, request: null, isRoot: true });
        let bestFormat = null;
        let bestMatchPosition = Infinity;
        for (const format of this._formats) {
          const matchPosition = await format._getMatchPosition(this);
          if (matchPosition !== null && matchPosition < bestMatchPosition) {
            bestFormat = format;
            bestMatchPosition = matchPosition;
            if (matchPosition === 0) {
              break;
            }
          }
        }
        if (!bestFormat) {
          throw new UnsupportedInputFormatError();
        }
        this._format = bestFormat;
        this._onFormatDetermined?.(bestFormat);
        return bestFormat._createDemuxer(this);
      })();
    }
    /**
     * Returns the source from which this input file reads data for the root path.
     */
    get source() {
      return this._rootSource;
    }
    /**
     * Returns the format of the input file. You can compare this result directly to the {@link InputFormat} singletons
     * or use `instanceof` checks for subset-aware logic (for example, `format instanceof MatroskaInputFormat` is true
     * for both MKV and WebM).
     */
    async getFormat() {
      await this._getDemuxer();
      assert(this._format);
      return this._format;
    }
    /** Returns `true` if the format of the input file is known and the file can be read, `false` otherwise. */
    async canRead() {
      try {
        await this._getDemuxer();
        return true;
      } catch (error) {
        if (error instanceof UnsupportedInputFormatError) {
          return false;
        }
        throw error;
      }
    }
    /**
     * Returns the timestamp at which the input file starts. More precisely, returns the smallest starting timestamp
     * among all tracks.
     *
     * Optionally, you can pass in the list of tracks for which you want to compute the starting timestamp.
     *
     * Note that this method is potentially expensive for inputs with many tracks (such as HLS manifests), since it
     * probes every track.
     */
    async getFirstTimestamp(tracks) {
      tracks ??= await this.getTracks();
      const filtered = tracks.filter((x) => x !== null);
      if (filtered.length === 0) {
        return 0;
      }
      const firstTimestamps = await Promise.all(filtered.map((x) => x.getFirstTimestampOrNull()));
      const result = Math.min(...firstTimestamps.map((x) => x ?? Infinity));
      return result === Infinity ? 0 : result;
    }
    /**
     * Computes the duration of the input file, in seconds. More precisely, returns the largest end timestamp among
     * all tracks.
     *
     * Optionally, you can pass in the list of tracks for which you want to compute the duration.
     *
     * This method can be potentially expensive depending on the underlying file format, because it returns the most
     * accurate duration possible and must check all tracks. Use {@link Input.getDurationFromMetadata} for a faster but
     * less accurate estimate of duration.
     *
     * By default, when any track in the underlying media is live, this method will only resolve once the live stream
     * ends. If you want to query the current duration of the media, set {@link PacketRetrievalOptions.skipLiveWait}
     * to `true` in the options.
     */
    async computeDuration(tracks, options) {
      tracks ??= await this.getTracks();
      const filtered = tracks.filter((x) => x !== null);
      if (filtered.length === 0) {
        return 0;
      }
      const tracksDurations = await Promise.all(filtered.map((x) => x.computeDurationOrNull(options)));
      const result = Math.max(...tracksDurations.map((x) => x ?? -Infinity));
      return result === -Infinity ? 0 : result;
    }
    /**
     * Gets the duration (end timestamp) in seconds of the input file from metadata stored in the file. This value may
     * be approximate or diverge from the actual, precise duration returned by `.computeDuration()`, but compared to
     * that method, this method is cheaper. When the duration cannot be determined from the file metadata, `null`
     * is returned.
     *
     * Optionally, you can pass in the list of tracks for which you want to get the duration from metadata.
     *
     * By default, when the underlying media is live, this method will only resolve once the live stream
     * ends. If you want to query the current duration of the media, set
     * {@link DurationMetadataRequestOptions.skipLiveWait} to `true` in the options.
     */
    async getDurationFromMetadata(tracks, options) {
      tracks ??= await this.getTracks();
      const filtered = tracks.filter((x) => x !== null);
      const tracksDurations = await Promise.all(filtered.map((x) => x.getDurationFromMetadata(options)));
      const nonNullDurations = tracksDurations.filter((x) => x !== null);
      if (nonNullDurations.length === 0) {
        return null;
      }
      return Math.max(...nonNullDurations);
    }
    /**
     * Returns the list of all tracks of this input file in the order in which they appear in the file. An optional
     * query can be provided.
     */
    async getTracks(query) {
      query &&= toValidatedInputTrackQuery(query);
      const backings = await this._getTrackBackings();
      const tracks = backings.map((backing) => this._wrapBackingAsTrack(backing));
      return queryInputTracks(tracks, query);
    }
    /** Returns the list of all video tracks of this input file. An optional query can be provided. */
    async getVideoTracks(query) {
      query &&= toValidatedInputTrackQuery(query);
      const tracks = await this.getTracks();
      const videoTracks = tracks.filter((x) => x.isVideoTrack());
      return queryInputTracks(videoTracks, query);
    }
    /** Returns the list of all audio tracks of this input file. An optional query can be provided. */
    async getAudioTracks(query) {
      query &&= toValidatedInputTrackQuery(query);
      const tracks = await this.getTracks();
      const audioTracks = tracks.filter((x) => x.isAudioTrack());
      return queryInputTracks(audioTracks, query);
    }
    /**
     * Returns the primary video track of this input file, or null if there are no video tracks.
     *
     * Multiple factors determine which track is considered primary, including its position in the file, disposition,
     * bitrate (higher bitrate is preferred), and if it can be paired with an audio track.
     */
    async getPrimaryVideoTrack(query) {
      query &&= toValidatedInputTrackQuery(query);
      const merged = mergeInputTrackQueries(query, {
        sortBy: async (t) => [
          prefer((await t.getDisposition()).default),
          prefer(await t.hasPairableAudioTrack()),
          prefer(!await t.hasOnlyKeyPackets()),
          desc(await t.getBitrate())
        ]
      });
      const sorted = await this.getVideoTracks(merged);
      return sorted[0] ?? null;
    }
    /**
     * Returns the primary audio track of this input file, or null if there are no audio tracks.
     *
     * Multiple factors determine which track is considered primary, including its position in the file, disposition,
     * bitrate (higher bitrate is preferred), and if it can be paired with the primary video track.
     */
    async getPrimaryAudioTrack(query) {
      query &&= toValidatedInputTrackQuery(query);
      const primaryVideoTrack = await this.getPrimaryVideoTrack();
      const merged = mergeInputTrackQueries(query, {
        sortBy: async (t) => [
          prefer(!primaryVideoTrack || t.canBePairedWith(primaryVideoTrack)),
          prefer((await t.getDisposition()).default),
          desc(await t.getBitrate())
        ]
      });
      const sorted = await this.getAudioTracks(merged);
      return sorted[0] ?? null;
    }
    /** @internal */
    async _getTrackBackings() {
      const demuxer = await this._getDemuxer();
      return this._trackBackingsCache ??= await demuxer.getTrackBackings();
    }
    /** @internal */
    _wrapBackingAsTrack(backing) {
      const existing = this._backingToTrack.get(backing);
      if (existing) {
        return existing;
      }
      const type = backing.getType();
      const track = type === "video" ? new InputVideoTrack(this, backing) : new InputAudioTrack(this, backing);
      this._backingToTrack.set(backing, track);
      return track;
    }
    /** Returns the full MIME type of this input file, including track codecs. */
    async getMimeType() {
      const demuxer = await this._getDemuxer();
      return demuxer.getMimeType();
    }
    /**
     * Returns descriptive metadata tags about the media file, such as title, author, date, cover art, or other
     * attached files.
     */
    async getMetadataTags() {
      const demuxer = await this._getDemuxer();
      return demuxer.getMetadataTags();
    }
    /**
     * Disposes this input and frees connected resources. When an input is disposed, ongoing read operations will be
     * canceled, all future read operations will fail, any open decoders will be closed, and all ongoing media sink
     * operations will be canceled. Disallowed and canceled operations will throw an {@link InputDisposedError}.
     *
     * You are expected not to use an input after disposing it. While some operations may still work, it is not
     * specified and may change in any future update.
     */
    dispose() {
      if (this._disposed) {
        return;
      }
      this._disposed = true;
      for (const callback of this._disposeCallbacks) {
        callback();
      }
      this._disposeCallbacks.clear();
      for (const ref of this._sourceRefs) {
        ref.free();
      }
      this._sourceRefs.length = 0;
      this._sourceCache.length = 0;
      if (this._demuxerPromise) {
        void this._demuxerPromise.then((demuxer) => demuxer.dispose()).catch(() => {
        });
      }
    }
    /**
     * Calls `.dispose()` on the input, implementing the `Disposable` interface for use with
     * JavaScript Explicit Resource Management features.
     */
    [Symbol.dispose]() {
      this.dispose();
    }
  };
  var UnsupportedInputFormatError = class extends Error {
    /** Creates a new {@link UnsupportedInputFormatError}. */
    constructor(message = "Input has an unsupported or unrecognizable format.") {
      super(message);
      this.name = "UnsupportedInputFormatError";
    }
  };
  var InputDisposedError = class extends Error {
    /** Creates a new {@link InputDisposedError}. */
    constructor(message = "Input has been disposed.") {
      super(message);
      this.name = "InputDisposedError";
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/reader.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Reader = class {
    constructor(source2) {
      this.source = source2;
    }
    get fileSize() {
      const size = this.source._getFileSize();
      if (size === void 0) {
        throw new Error("Reading file size too early; read required first.");
      }
      return size;
    }
    get fileSizeNonStrict() {
      return this.source._getFileSize() ?? null;
    }
    requestSlice(start, length) {
      if (this.source._disposed) {
        throw new InputDisposedError();
      }
      if (start < 0) {
        return null;
      }
      if (this.fileSizeNonStrict !== null && start + length > this.fileSizeNonStrict) {
        return null;
      }
      if (length === 0) {
        const buffer = new Uint8Array(0);
        return new FileSlice(buffer, toDataView(buffer), 0, start, start);
      }
      const end = start + length;
      const result = this.source._read(start, end, DEFAULT_MIN_READ_POSITION, DEFAULT_MAX_READ_POSITION);
      if (isThenable(result)) {
        return result.then((x) => {
          if (!x) {
            return null;
          }
          return new FileSlice(x.bytes, x.view, x.offset, start, end);
        });
      } else {
        if (!result) {
          return null;
        }
        return new FileSlice(result.bytes, result.view, result.offset, start, end);
      }
    }
    requestSliceRange(start, minLength, maxLength) {
      if (this.source._disposed) {
        throw new InputDisposedError();
      }
      if (start < 0) {
        return null;
      }
      if (this.fileSizeNonStrict !== null) {
        return this.requestSlice(start, clamp(this.fileSizeNonStrict - start, minLength, maxLength));
      } else {
        const promisedAttempt = this.requestSlice(start, maxLength);
        const handleAttempt = (attempt) => {
          if (attempt) {
            return attempt;
          }
          assert(this.fileSizeNonStrict !== null);
          return this.requestSlice(start, clamp(this.fileSizeNonStrict - start, minLength, maxLength));
        };
        if (isThenable(promisedAttempt)) {
          return promisedAttempt.then(handleAttempt);
        } else {
          return handleAttempt(promisedAttempt);
        }
      }
    }
    requestEntireFile() {
      if (this.fileSizeNonStrict !== null) {
        return this.requestSlice(0, this.fileSizeNonStrict);
      }
      const CHUNK_SIZE = 1024;
      return (async () => {
        const chunks = [];
        let currentSize = 0;
        while (true) {
          if (chunks.length === 1 && this.fileSizeNonStrict !== null) {
            return this.requestSlice(0, this.fileSizeNonStrict);
          }
          let slice = this.requestSliceRange(currentSize, 0, CHUNK_SIZE);
          if (isThenable(slice))
            slice = await slice;
          if (!slice || slice.length === 0) {
            break;
          }
          const chunk = readBytes(slice, slice.length);
          chunks.push(chunk);
          currentSize += slice.length;
        }
        const joined = new Uint8Array(currentSize);
        let offset = 0;
        for (const chunk of chunks) {
          joined.set(chunk, offset);
          offset += chunk.length;
        }
        return new FileSlice(joined, toDataView(joined), 0, 0, currentSize);
      })();
    }
  };
  var FileSlice = class _FileSlice {
    constructor(bytes2, view2, offset, start, end) {
      this.bytes = bytes2;
      this.view = view2;
      this.offset = offset;
      this.start = start;
      this.end = end;
      this.bufferPos = start - offset;
    }
    static tempFromBytes(bytes2) {
      return new _FileSlice(bytes2, toDataView(bytes2), 0, 0, bytes2.length);
    }
    get length() {
      return this.end - this.start;
    }
    get filePos() {
      return this.offset + this.bufferPos;
    }
    set filePos(value) {
      this.bufferPos = value - this.offset;
    }
    /** The number of bytes left from the current pos to the end of the slice. */
    get remainingLength() {
      return Math.max(this.end - this.filePos, 0);
    }
    skip(byteCount) {
      this.bufferPos += byteCount;
    }
    /** Creates a new subslice of this slice whose byte range must be contained within this slice. */
    slice(filePos, length = this.end - filePos) {
      if (filePos < this.start || filePos + length > this.end) {
        throw new RangeError("Slicing outside of original slice.");
      }
      return new _FileSlice(this.bytes, this.view, this.offset, filePos, filePos + length);
    }
  };
  var checkIsInRange = (slice, bytesToRead) => {
    if (bytesToRead < 0 || slice.filePos < slice.start || slice.filePos + bytesToRead > slice.end) {
      throw new RangeError(`Tried reading [${slice.filePos}, ${slice.filePos + bytesToRead}), but slice is [${slice.start}, ${slice.end}). This is likely an internal error, please report it alongside the file that caused it.`);
    }
  };
  var readBytes = (slice, length) => {
    checkIsInRange(slice, length);
    const bytes2 = slice.bytes.subarray(slice.bufferPos, slice.bufferPos + length);
    slice.bufferPos += length;
    return bytes2;
  };
  var readU8 = (slice) => {
    checkIsInRange(slice, 1);
    return slice.view.getUint8(slice.bufferPos++);
  };
  var readU16Be = (slice) => {
    checkIsInRange(slice, 2);
    const value = slice.view.getUint16(slice.bufferPos, false);
    slice.bufferPos += 2;
    return value;
  };
  var readU24Be = (slice) => {
    checkIsInRange(slice, 3);
    const value = getUint24(slice.view, slice.bufferPos, false);
    slice.bufferPos += 3;
    return value;
  };
  var readI16Be = (slice) => {
    checkIsInRange(slice, 2);
    const value = slice.view.getInt16(slice.bufferPos, false);
    slice.bufferPos += 2;
    return value;
  };
  var readU32Be = (slice) => {
    checkIsInRange(slice, 4);
    const value = slice.view.getUint32(slice.bufferPos, false);
    slice.bufferPos += 4;
    return value;
  };
  var readI32Be = (slice) => {
    checkIsInRange(slice, 4);
    const value = slice.view.getInt32(slice.bufferPos, false);
    slice.bufferPos += 4;
    return value;
  };
  var readU64Be = (slice) => {
    const high = readU32Be(slice);
    const low = readU32Be(slice);
    return high * 4294967296 + low;
  };
  var readI64Be = (slice) => {
    const high = readI32Be(slice);
    const low = readU32Be(slice);
    return high * 4294967296 + low;
  };
  var readF64Be = (slice) => {
    checkIsInRange(slice, 8);
    const value = slice.view.getFloat64(slice.bufferPos, false);
    slice.bufferPos += 8;
    return value;
  };
  var readAscii = (slice, length) => {
    checkIsInRange(slice, length);
    let str = "";
    for (let i = 0; i < length; i++) {
      str += String.fromCharCode(slice.bytes[slice.bufferPos++]);
    }
    return str;
  };

  // ../../../node_modules/mediabunny/dist/modules/src/adts/adts-reader.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var MIN_ADTS_FRAME_HEADER_SIZE = 7;
  var MAX_ADTS_FRAME_HEADER_SIZE = 9;
  var readAdtsFrameHeader = (slice) => {
    const startPos = slice.filePos;
    if (slice.remainingLength < MIN_ADTS_FRAME_HEADER_SIZE) {
      return null;
    }
    const bytes2 = readBytes(slice, MIN_ADTS_FRAME_HEADER_SIZE);
    const bitstream = new Bitstream(bytes2);
    const syncword = bitstream.readBits(12);
    if (syncword !== 4095) {
      return null;
    }
    bitstream.skipBits(1);
    const layer = bitstream.readBits(2);
    if (layer !== 0) {
      return null;
    }
    const protectionAbsence = bitstream.readBits(1);
    const objectType = bitstream.readBits(2) + 1;
    const samplingFrequencyIndex = bitstream.readBits(4);
    if (samplingFrequencyIndex >= aacFrequencyTable.length) {
      return null;
    }
    bitstream.skipBits(1);
    const channelConfiguration = bitstream.readBits(3);
    bitstream.skipBits(1);
    bitstream.skipBits(1);
    bitstream.skipBits(1);
    bitstream.skipBits(1);
    const frameLength = bitstream.readBits(13);
    bitstream.skipBits(11);
    const numberOfAacFrames = bitstream.readBits(2) + 1;
    if (numberOfAacFrames !== 1) {
      return null;
    }
    let crcCheck = null;
    if (protectionAbsence === 0) {
      if (slice.remainingLength < 2) {
        return null;
      }
      crcCheck = readU16Be(slice);
    }
    if (frameLength < slice.filePos - startPos) {
      return null;
    }
    return {
      objectType,
      samplingFrequencyIndex,
      channelConfiguration,
      frameLength,
      numberOfAacFrames,
      crcCheck,
      startPos
    };
  };

  // ../../../node_modules/mediabunny/dist/modules/src/codec-data.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var AvcNalUnitType;
  (function(AvcNalUnitType2) {
    AvcNalUnitType2[AvcNalUnitType2["NON_IDR_SLICE"] = 1] = "NON_IDR_SLICE";
    AvcNalUnitType2[AvcNalUnitType2["SLICE_DPA"] = 2] = "SLICE_DPA";
    AvcNalUnitType2[AvcNalUnitType2["SLICE_DPB"] = 3] = "SLICE_DPB";
    AvcNalUnitType2[AvcNalUnitType2["SLICE_DPC"] = 4] = "SLICE_DPC";
    AvcNalUnitType2[AvcNalUnitType2["IDR"] = 5] = "IDR";
    AvcNalUnitType2[AvcNalUnitType2["SEI"] = 6] = "SEI";
    AvcNalUnitType2[AvcNalUnitType2["SPS"] = 7] = "SPS";
    AvcNalUnitType2[AvcNalUnitType2["PPS"] = 8] = "PPS";
    AvcNalUnitType2[AvcNalUnitType2["AUD"] = 9] = "AUD";
    AvcNalUnitType2[AvcNalUnitType2["SPS_EXT"] = 13] = "SPS_EXT";
  })(AvcNalUnitType || (AvcNalUnitType = {}));
  var HevcNalUnitType;
  (function(HevcNalUnitType2) {
    HevcNalUnitType2[HevcNalUnitType2["RASL_N"] = 8] = "RASL_N";
    HevcNalUnitType2[HevcNalUnitType2["RASL_R"] = 9] = "RASL_R";
    HevcNalUnitType2[HevcNalUnitType2["BLA_W_LP"] = 16] = "BLA_W_LP";
    HevcNalUnitType2[HevcNalUnitType2["RSV_IRAP_VCL23"] = 23] = "RSV_IRAP_VCL23";
    HevcNalUnitType2[HevcNalUnitType2["VPS_NUT"] = 32] = "VPS_NUT";
    HevcNalUnitType2[HevcNalUnitType2["SPS_NUT"] = 33] = "SPS_NUT";
    HevcNalUnitType2[HevcNalUnitType2["PPS_NUT"] = 34] = "PPS_NUT";
    HevcNalUnitType2[HevcNalUnitType2["AUD_NUT"] = 35] = "AUD_NUT";
    HevcNalUnitType2[HevcNalUnitType2["PREFIX_SEI_NUT"] = 39] = "PREFIX_SEI_NUT";
    HevcNalUnitType2[HevcNalUnitType2["SUFFIX_SEI_NUT"] = 40] = "SUFFIX_SEI_NUT";
  })(HevcNalUnitType || (HevcNalUnitType = {}));
  var iterateNalUnitsInAnnexB = function* (packetData) {
    let i = 0;
    let nalStart = -1;
    while (i < packetData.length - 2) {
      const zeroIndex = packetData.indexOf(0, i);
      if (zeroIndex === -1 || zeroIndex >= packetData.length - 2) {
        break;
      }
      i = zeroIndex;
      let startCodeLength = 0;
      if (i + 3 < packetData.length && packetData[i + 1] === 0 && packetData[i + 2] === 0 && packetData[i + 3] === 1) {
        startCodeLength = 4;
      } else if (packetData[i + 1] === 0 && packetData[i + 2] === 1) {
        startCodeLength = 3;
      }
      if (startCodeLength === 0) {
        i++;
        continue;
      }
      if (nalStart !== -1 && i > nalStart) {
        yield {
          offset: nalStart,
          length: i - nalStart
        };
      }
      nalStart = i + startCodeLength;
      i = nalStart;
    }
    if (nalStart !== -1 && nalStart < packetData.length) {
      yield {
        offset: nalStart,
        length: packetData.length - nalStart
      };
    }
  };
  var iterateNalUnitsInLengthPrefixed = function* (packetData, lengthSize) {
    let offset = 0;
    const dataView = new DataView(packetData.buffer, packetData.byteOffset, packetData.byteLength);
    while (offset + lengthSize <= packetData.length) {
      let nalUnitLength;
      if (lengthSize === 1) {
        nalUnitLength = dataView.getUint8(offset);
      } else if (lengthSize === 2) {
        nalUnitLength = dataView.getUint16(offset, false);
      } else if (lengthSize === 3) {
        nalUnitLength = getUint24(dataView, offset, false);
      } else {
        assert(lengthSize === 4);
        nalUnitLength = dataView.getUint32(offset, false);
      }
      offset += lengthSize;
      yield {
        offset,
        length: nalUnitLength
      };
      offset += nalUnitLength;
    }
  };
  var iterateAvcNalUnits = (packetData, decoderConfig) => {
    if (decoderConfig.description) {
      const bytes2 = toUint8Array(decoderConfig.description);
      const lengthSizeMinusOne = bytes2[4] & 3;
      const lengthSize = lengthSizeMinusOne + 1;
      return iterateNalUnitsInLengthPrefixed(packetData, lengthSize);
    } else {
      return iterateNalUnitsInAnnexB(packetData);
    }
  };
  var extractNalUnitTypeForAvc = (byte) => {
    return byte & 31;
  };
  var removeEmulationPreventionBytes = (data) => {
    const result = new Uint8Array(data.length);
    const len = data.length;
    let resultLength = 0;
    for (let i = 0; i < len; i++) {
      if (i + 2 < len && data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 3) {
        result[resultLength++] = 0;
        result[resultLength++] = 0;
        i += 2;
      } else {
        result[resultLength++] = data[i];
      }
    }
    return result.subarray(0, resultLength);
  };
  var ANNEX_B_START_CODE = new Uint8Array([0, 0, 0, 1]);
  var concatNalUnitsInLengthPrefixed = (nalUnits, lengthSize) => {
    const totalLength = nalUnits.reduce((a, b) => a + lengthSize + b.byteLength, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const nalUnit of nalUnits) {
      const dataView = new DataView(result.buffer, result.byteOffset, result.byteLength);
      switch (lengthSize) {
        case 1:
          dataView.setUint8(offset, nalUnit.byteLength);
          break;
        case 2:
          dataView.setUint16(offset, nalUnit.byteLength, false);
          break;
        case 3:
          setUint24(dataView, offset, nalUnit.byteLength, false);
          break;
        case 4:
          dataView.setUint32(offset, nalUnit.byteLength, false);
          break;
      }
      offset += lengthSize;
      result.set(nalUnit, offset);
      offset += nalUnit.byteLength;
    }
    return result;
  };
  var extractAvcDecoderConfigurationRecord = (packetData) => {
    try {
      const spsUnits = [];
      const ppsUnits = [];
      const spsExtUnits = [];
      for (const loc of iterateNalUnitsInAnnexB(packetData)) {
        const nalUnit = packetData.subarray(loc.offset, loc.offset + loc.length);
        const type = extractNalUnitTypeForAvc(nalUnit[0]);
        if (type === AvcNalUnitType.SPS && spsUnits.length < 31) {
          spsUnits.push(nalUnit);
        } else if (type === AvcNalUnitType.PPS && ppsUnits.length < 255) {
          ppsUnits.push(nalUnit);
        } else if (type === AvcNalUnitType.SPS_EXT && spsExtUnits.length < 255) {
          spsExtUnits.push(nalUnit);
        }
      }
      if (spsUnits.length === 0) {
        return null;
      }
      if (ppsUnits.length === 0) {
        return null;
      }
      const spsData = spsUnits[0];
      const spsInfo = parseAvcSps(spsData);
      if (!spsInfo) {
        return null;
      }
      const hasExtendedData = avcProfileHasExtendedConfigurationData(spsInfo.profileIdc);
      return {
        configurationVersion: 1,
        avcProfileIndication: spsInfo.profileIdc,
        profileCompatibility: spsInfo.constraintFlags,
        avcLevelIndication: spsInfo.levelIdc,
        lengthSizeMinusOne: 3,
        // Typically 4 bytes for length field
        sequenceParameterSets: spsUnits,
        pictureParameterSets: ppsUnits,
        chromaFormat: hasExtendedData ? spsInfo.chromaFormatIdc : null,
        bitDepthLumaMinus8: hasExtendedData ? spsInfo.bitDepthLumaMinus8 : null,
        bitDepthChromaMinus8: hasExtendedData ? spsInfo.bitDepthChromaMinus8 : null,
        sequenceParameterSetExt: hasExtendedData ? spsExtUnits : null
      };
    } catch (error) {
      Logging._error("Error building AVC Decoder Configuration Record:", error);
      return null;
    }
  };
  var serializeAvcDecoderConfigurationRecord = (record) => {
    const bytes2 = [];
    bytes2.push(record.configurationVersion);
    bytes2.push(record.avcProfileIndication);
    bytes2.push(record.profileCompatibility);
    bytes2.push(record.avcLevelIndication);
    bytes2.push(252 | record.lengthSizeMinusOne & 3);
    bytes2.push(224 | record.sequenceParameterSets.length & 31);
    for (const sps of record.sequenceParameterSets) {
      const length = sps.byteLength;
      bytes2.push(length >> 8);
      bytes2.push(length & 255);
      for (let i = 0; i < length; i++) {
        bytes2.push(sps[i]);
      }
    }
    bytes2.push(record.pictureParameterSets.length);
    for (const pps of record.pictureParameterSets) {
      const length = pps.byteLength;
      bytes2.push(length >> 8);
      bytes2.push(length & 255);
      for (let i = 0; i < length; i++) {
        bytes2.push(pps[i]);
      }
    }
    if (avcProfileHasExtendedConfigurationData(record.avcProfileIndication) && record.chromaFormat !== null) {
      assert(record.bitDepthLumaMinus8 !== null);
      assert(record.bitDepthChromaMinus8 !== null);
      assert(record.sequenceParameterSetExt !== null);
      bytes2.push(252 | record.chromaFormat & 3);
      bytes2.push(248 | record.bitDepthLumaMinus8 & 7);
      bytes2.push(248 | record.bitDepthChromaMinus8 & 7);
      bytes2.push(record.sequenceParameterSetExt.length);
      for (const spsExt of record.sequenceParameterSetExt) {
        const length = spsExt.byteLength;
        bytes2.push(length >> 8);
        bytes2.push(length & 255);
        for (let i = 0; i < length; i++) {
          bytes2.push(spsExt[i]);
        }
      }
    }
    return new Uint8Array(bytes2);
  };
  var deserializeAvcDecoderConfigurationRecord = (data) => {
    try {
      const view2 = toDataView(data);
      let offset = 0;
      const configurationVersion = view2.getUint8(offset++);
      const avcProfileIndication = view2.getUint8(offset++);
      const profileCompatibility = view2.getUint8(offset++);
      const avcLevelIndication = view2.getUint8(offset++);
      const lengthSizeMinusOne = view2.getUint8(offset++) & 3;
      const numOfSequenceParameterSets = view2.getUint8(offset++) & 31;
      const sequenceParameterSets = [];
      for (let i = 0; i < numOfSequenceParameterSets; i++) {
        const length = view2.getUint16(offset, false);
        offset += 2;
        sequenceParameterSets.push(data.subarray(offset, offset + length));
        offset += length;
      }
      const numOfPictureParameterSets = view2.getUint8(offset++);
      const pictureParameterSets = [];
      for (let i = 0; i < numOfPictureParameterSets; i++) {
        const length = view2.getUint16(offset, false);
        offset += 2;
        pictureParameterSets.push(data.subarray(offset, offset + length));
        offset += length;
      }
      const record = {
        configurationVersion,
        avcProfileIndication,
        profileCompatibility,
        avcLevelIndication,
        lengthSizeMinusOne,
        sequenceParameterSets,
        pictureParameterSets,
        chromaFormat: null,
        bitDepthLumaMinus8: null,
        bitDepthChromaMinus8: null,
        sequenceParameterSetExt: null
      };
      if (avcProfileHasExtendedConfigurationData(avcProfileIndication) && offset + 4 <= data.length) {
        const chromaFormat = view2.getUint8(offset++) & 3;
        const bitDepthLumaMinus8 = view2.getUint8(offset++) & 7;
        const bitDepthChromaMinus8 = view2.getUint8(offset++) & 7;
        const numOfSequenceParameterSetExt = view2.getUint8(offset++);
        record.chromaFormat = chromaFormat;
        record.bitDepthLumaMinus8 = bitDepthLumaMinus8;
        record.bitDepthChromaMinus8 = bitDepthChromaMinus8;
        const sequenceParameterSetExt = [];
        for (let i = 0; i < numOfSequenceParameterSetExt; i++) {
          const length = view2.getUint16(offset, false);
          offset += 2;
          sequenceParameterSetExt.push(data.subarray(offset, offset + length));
          offset += length;
        }
        record.sequenceParameterSetExt = sequenceParameterSetExt;
      }
      return record;
    } catch (error) {
      Logging._error("Error deserializing AVC Decoder Configuration Record:", error);
      return null;
    }
  };
  var avcProfileHasExtendedConfigurationData = (profileIdc) => {
    return profileIdc !== 66 && profileIdc !== 77 && profileIdc !== 88;
  };
  var AVC_HEVC_ASPECT_RATIO_IDC_TABLE = {
    1: { num: 1, den: 1 },
    2: { num: 12, den: 11 },
    3: { num: 10, den: 11 },
    4: { num: 16, den: 11 },
    5: { num: 40, den: 33 },
    6: { num: 24, den: 11 },
    7: { num: 20, den: 11 },
    8: { num: 32, den: 11 },
    9: { num: 80, den: 33 },
    10: { num: 18, den: 11 },
    11: { num: 15, den: 11 },
    12: { num: 64, den: 33 },
    13: { num: 160, den: 99 },
    14: { num: 4, den: 3 },
    15: { num: 3, den: 2 },
    16: { num: 2, den: 1 }
  };
  var parseAvcSps = (sps) => {
    try {
      const emulationUnpreventedBytes = removeEmulationPreventionBytes(sps);
      const bitstream = new Bitstream(emulationUnpreventedBytes);
      bitstream.skipBits(1);
      bitstream.skipBits(2);
      const nalUnitType = bitstream.readBits(5);
      if (nalUnitType !== 7) {
        return null;
      }
      const profileIdc = bitstream.readAlignedByte();
      const constraintFlags = bitstream.readAlignedByte();
      const levelIdc = bitstream.readAlignedByte();
      readExpGolomb(bitstream);
      let chromaFormatIdc = 1;
      let bitDepthLumaMinus8 = 0;
      let bitDepthChromaMinus8 = 0;
      let separateColourPlaneFlag = 0;
      if (profileIdc === 100 || profileIdc === 110 || profileIdc === 122 || profileIdc === 244 || profileIdc === 44 || profileIdc === 83 || profileIdc === 86 || profileIdc === 118 || profileIdc === 128 || profileIdc === 138 || profileIdc === 139 || profileIdc === 134 || profileIdc === 135 || profileIdc === 144) {
        chromaFormatIdc = readExpGolomb(bitstream);
        if (chromaFormatIdc === 3) {
          separateColourPlaneFlag = bitstream.readBits(1);
        }
        bitDepthLumaMinus8 = readExpGolomb(bitstream);
        bitDepthChromaMinus8 = readExpGolomb(bitstream);
        bitstream.skipBits(1);
        const seqScalingMatrixPresentFlag = bitstream.readBits(1);
        if (seqScalingMatrixPresentFlag) {
          for (let i = 0; i < (chromaFormatIdc !== 3 ? 8 : 12); i++) {
            const seqScalingListPresentFlag = bitstream.readBits(1);
            if (seqScalingListPresentFlag) {
              const sizeOfScalingList = i < 6 ? 16 : 64;
              let lastScale = 8;
              let nextScale = 8;
              for (let j = 0; j < sizeOfScalingList; j++) {
                if (nextScale !== 0) {
                  const deltaScale = readSignedExpGolomb(bitstream);
                  nextScale = (lastScale + deltaScale + 256) % 256;
                }
                lastScale = nextScale === 0 ? lastScale : nextScale;
              }
            }
          }
        }
      }
      readExpGolomb(bitstream);
      const picOrderCntType = readExpGolomb(bitstream);
      if (picOrderCntType === 0) {
        readExpGolomb(bitstream);
      } else if (picOrderCntType === 1) {
        bitstream.skipBits(1);
        readSignedExpGolomb(bitstream);
        readSignedExpGolomb(bitstream);
        const numRefFramesInPicOrderCntCycle = readExpGolomb(bitstream);
        for (let i = 0; i < numRefFramesInPicOrderCntCycle; i++) {
          readSignedExpGolomb(bitstream);
        }
      }
      const maxNumRefFrames = readExpGolomb(bitstream);
      bitstream.skipBits(1);
      const picWidthInMbsMinus1 = readExpGolomb(bitstream);
      const picHeightInMapUnitsMinus1 = readExpGolomb(bitstream);
      const frameMbsOnlyFlag = bitstream.readBits(1);
      if (!frameMbsOnlyFlag) {
        bitstream.skipBits(1);
      }
      const codedWidth = 16 * (picWidthInMbsMinus1 + 1);
      const codedHeight = 16 * (2 - frameMbsOnlyFlag) * (picHeightInMapUnitsMinus1 + 1);
      let displayWidth = codedWidth;
      let displayHeight = codedHeight;
      bitstream.skipBits(1);
      const frameCroppingFlag = bitstream.readBits(1);
      if (frameCroppingFlag) {
        const frameCropLeftOffset = readExpGolomb(bitstream);
        const frameCropRightOffset = readExpGolomb(bitstream);
        const frameCropTopOffset = readExpGolomb(bitstream);
        const frameCropBottomOffset = readExpGolomb(bitstream);
        let cropUnitX;
        let cropUnitY;
        const chromaArrayType = separateColourPlaneFlag === 0 ? chromaFormatIdc : 0;
        if (chromaArrayType === 0) {
          cropUnitX = 1;
          cropUnitY = 2 - frameMbsOnlyFlag;
        } else {
          const subWidthC = chromaFormatIdc === 3 ? 1 : 2;
          const subHeightC = chromaFormatIdc === 1 ? 2 : 1;
          cropUnitX = subWidthC;
          cropUnitY = subHeightC * (2 - frameMbsOnlyFlag);
        }
        displayWidth -= cropUnitX * (frameCropLeftOffset + frameCropRightOffset);
        displayHeight -= cropUnitY * (frameCropTopOffset + frameCropBottomOffset);
      }
      if (displayWidth <= 0 || displayHeight <= 0) {
        return null;
      }
      let colourPrimaries = 2;
      let transferCharacteristics = 2;
      let matrixCoefficients = 2;
      let fullRangeFlag = 0;
      let pixelAspectRatio = { num: 1, den: 1 };
      let numReorderFrames = null;
      let maxDecFrameBuffering = null;
      let bitstreamRestrictionFlagBitOffset = null;
      let bitstreamRestrictionFlag = null;
      const vuiParametersFlagBitOffset = bitstream.pos;
      const vuiParametersPresentFlag = bitstream.readBits(1);
      if (vuiParametersPresentFlag) {
        const aspectRatioInfoPresentFlag = bitstream.readBits(1);
        if (aspectRatioInfoPresentFlag) {
          const aspectRatioIdc = bitstream.readBits(8);
          if (aspectRatioIdc === 255) {
            pixelAspectRatio = {
              num: bitstream.readBits(16),
              den: bitstream.readBits(16)
            };
          } else {
            const aspectRatio = AVC_HEVC_ASPECT_RATIO_IDC_TABLE[aspectRatioIdc];
            if (aspectRatio) {
              pixelAspectRatio = aspectRatio;
            }
          }
        }
        const overscanInfoPresentFlag = bitstream.readBits(1);
        if (overscanInfoPresentFlag) {
          bitstream.skipBits(1);
        }
        const videoSignalTypePresentFlag = bitstream.readBits(1);
        if (videoSignalTypePresentFlag) {
          bitstream.skipBits(3);
          fullRangeFlag = bitstream.readBits(1);
          const colourDescriptionPresentFlag = bitstream.readBits(1);
          if (colourDescriptionPresentFlag) {
            colourPrimaries = bitstream.readBits(8);
            transferCharacteristics = bitstream.readBits(8);
            matrixCoefficients = bitstream.readBits(8);
          }
        }
        const chromaLocInfoPresentFlag = bitstream.readBits(1);
        if (chromaLocInfoPresentFlag) {
          readExpGolomb(bitstream);
          readExpGolomb(bitstream);
        }
        const timingInfoPresentFlag = bitstream.readBits(1);
        if (timingInfoPresentFlag) {
          bitstream.skipBits(32);
          bitstream.skipBits(32);
          bitstream.skipBits(1);
        }
        const nalHrdParametersPresentFlag = bitstream.readBits(1);
        if (nalHrdParametersPresentFlag) {
          skipAvcHrdParameters(bitstream);
        }
        const vclHrdParametersPresentFlag = bitstream.readBits(1);
        if (vclHrdParametersPresentFlag) {
          skipAvcHrdParameters(bitstream);
        }
        if (nalHrdParametersPresentFlag || vclHrdParametersPresentFlag) {
          bitstream.skipBits(1);
        }
        bitstream.skipBits(1);
        bitstreamRestrictionFlagBitOffset = bitstream.pos;
        bitstreamRestrictionFlag = bitstream.readBits(1);
        if (bitstreamRestrictionFlag) {
          bitstream.skipBits(1);
          readExpGolomb(bitstream);
          readExpGolomb(bitstream);
          readExpGolomb(bitstream);
          readExpGolomb(bitstream);
          numReorderFrames = Math.min(readExpGolomb(bitstream), 16);
          maxDecFrameBuffering = Math.min(readExpGolomb(bitstream), 16);
        }
      }
      if (numReorderFrames === null) {
        assert(maxDecFrameBuffering === null);
        const constraintSet3Flag = constraintFlags & 16;
        if ((profileIdc === 44 || profileIdc === 86 || profileIdc === 100 || profileIdc === 110 || profileIdc === 122 || profileIdc === 244) && constraintSet3Flag) {
          numReorderFrames = 0;
          maxDecFrameBuffering = 0;
        } else {
          const picWidthInMbs = picWidthInMbsMinus1 + 1;
          const picHeightInMapUnits = picHeightInMapUnitsMinus1 + 1;
          const frameHeightInMbs = (2 - frameMbsOnlyFlag) * picHeightInMapUnits;
          const isLevel1b = levelIdc === 11 && constraintSet3Flag && (profileIdc === 66 || profileIdc === 77 || profileIdc === 88);
          const levelInfo = AVC_LEVEL_TABLE.find((x) => x.level >= (isLevel1b ? 10 : levelIdc)) ?? last(AVC_LEVEL_TABLE);
          const maxDpbFrames = Math.min(Math.floor(levelInfo.maxDpbMbs / (picWidthInMbs * frameHeightInMbs)), 16);
          numReorderFrames = maxDpbFrames;
          maxDecFrameBuffering = Math.min(Math.max(maxDpbFrames, maxNumRefFrames), 16);
        }
      }
      assert(maxDecFrameBuffering !== null);
      return {
        emulationUnpreventedBytes,
        profileIdc,
        constraintFlags,
        levelIdc,
        frameMbsOnlyFlag,
        chromaFormatIdc,
        bitDepthLumaMinus8,
        bitDepthChromaMinus8,
        codedWidth,
        codedHeight,
        displayWidth,
        displayHeight,
        pixelAspectRatio,
        colourPrimaries,
        matrixCoefficients,
        transferCharacteristics,
        fullRangeFlag,
        numReorderFrames,
        maxDecFrameBuffering,
        vuiParametersFlagBitOffset,
        bitstreamRestrictionFlagBitOffset,
        bitstreamRestrictionFlag
      };
    } catch (error) {
      Logging._error("Error parsing AVC SPS:", error);
      return null;
    }
  };
  var skipAvcHrdParameters = (bitstream) => {
    const cpb_cnt_minus1 = readExpGolomb(bitstream);
    bitstream.skipBits(4);
    bitstream.skipBits(4);
    for (let i = 0; i <= cpb_cnt_minus1; i++) {
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      bitstream.skipBits(1);
    }
    bitstream.skipBits(5);
    bitstream.skipBits(5);
    bitstream.skipBits(5);
    bitstream.skipBits(5);
  };
  var iterateHevcNalUnits = (packetData, decoderConfig) => {
    if (decoderConfig.description) {
      const bytes2 = toUint8Array(decoderConfig.description);
      const lengthSizeMinusOne = bytes2[21] & 3;
      const lengthSize = lengthSizeMinusOne + 1;
      return iterateNalUnitsInLengthPrefixed(packetData, lengthSize);
    } else {
      return iterateNalUnitsInAnnexB(packetData);
    }
  };
  var extractNalUnitTypeForHevc = (byte) => {
    return byte >> 1 & 63;
  };
  var parseHevcSps = (sps) => {
    try {
      const bitstream = new Bitstream(removeEmulationPreventionBytes(sps));
      bitstream.skipBits(16);
      bitstream.readBits(4);
      const spsMaxSubLayersMinus1 = bitstream.readBits(3);
      const spsTemporalIdNestingFlag = bitstream.readBits(1);
      const { general_profile_space, general_tier_flag, general_profile_idc, general_profile_compatibility_flags, general_constraint_indicator_flags, general_level_idc } = parseProfileTierLevel(bitstream, spsMaxSubLayersMinus1);
      readExpGolomb(bitstream);
      const chromaFormatIdc = readExpGolomb(bitstream);
      let separateColourPlaneFlag = 0;
      if (chromaFormatIdc === 3) {
        separateColourPlaneFlag = bitstream.readBits(1);
      }
      const picWidthInLumaSamples = readExpGolomb(bitstream);
      const picHeightInLumaSamples = readExpGolomb(bitstream);
      let displayWidth = picWidthInLumaSamples;
      let displayHeight = picHeightInLumaSamples;
      if (bitstream.readBits(1)) {
        const confWinLeftOffset = readExpGolomb(bitstream);
        const confWinRightOffset = readExpGolomb(bitstream);
        const confWinTopOffset = readExpGolomb(bitstream);
        const confWinBottomOffset = readExpGolomb(bitstream);
        let subWidthC = 1;
        let subHeightC = 1;
        const chromaArrayType = separateColourPlaneFlag === 0 ? chromaFormatIdc : 0;
        if (chromaArrayType === 1) {
          subWidthC = 2;
          subHeightC = 2;
        } else if (chromaArrayType === 2) {
          subWidthC = 2;
          subHeightC = 1;
        }
        displayWidth -= (confWinLeftOffset + confWinRightOffset) * subWidthC;
        displayHeight -= (confWinTopOffset + confWinBottomOffset) * subHeightC;
      }
      if (displayWidth <= 0 || displayHeight <= 0) {
        return null;
      }
      const bitDepthLumaMinus8 = readExpGolomb(bitstream);
      const bitDepthChromaMinus8 = readExpGolomb(bitstream);
      const log2MaxPicOrderCntLsbMinus4 = readExpGolomb(bitstream);
      const spsSubLayerOrderingInfoPresentFlag = bitstream.readBits(1);
      const startI = spsSubLayerOrderingInfoPresentFlag ? 0 : spsMaxSubLayersMinus1;
      let spsMaxNumReorderPics = 0;
      for (let i = startI; i <= spsMaxSubLayersMinus1; i++) {
        readExpGolomb(bitstream);
        spsMaxNumReorderPics = readExpGolomb(bitstream);
        readExpGolomb(bitstream);
      }
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      if (bitstream.readBits(1)) {
        if (bitstream.readBits(1)) {
          skipScalingListData(bitstream);
        }
      }
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      if (bitstream.readBits(1)) {
        bitstream.skipBits(4);
        bitstream.skipBits(4);
        readExpGolomb(bitstream);
        readExpGolomb(bitstream);
        bitstream.skipBits(1);
      }
      const numShortTermRefPicSets = readExpGolomb(bitstream);
      skipAllStRefPicSets(bitstream, numShortTermRefPicSets);
      if (bitstream.readBits(1)) {
        const numLongTermRefPicsSps = readExpGolomb(bitstream);
        for (let i = 0; i < numLongTermRefPicsSps; i++) {
          bitstream.skipBits(log2MaxPicOrderCntLsbMinus4 + 4);
          bitstream.skipBits(1);
        }
      }
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      let colourPrimaries = 2;
      let transferCharacteristics = 2;
      let matrixCoefficients = 2;
      let fullRangeFlag = 0;
      let minSpatialSegmentationIdc = 0;
      let pixelAspectRatio = { num: 1, den: 1 };
      if (bitstream.readBits(1)) {
        const vui = parseHevcVui(bitstream, spsMaxSubLayersMinus1);
        pixelAspectRatio = vui.pixelAspectRatio;
        colourPrimaries = vui.colourPrimaries;
        transferCharacteristics = vui.transferCharacteristics;
        matrixCoefficients = vui.matrixCoefficients;
        fullRangeFlag = vui.fullRangeFlag;
        minSpatialSegmentationIdc = vui.minSpatialSegmentationIdc;
      }
      return {
        displayWidth,
        displayHeight,
        pixelAspectRatio,
        colourPrimaries,
        transferCharacteristics,
        matrixCoefficients,
        fullRangeFlag,
        // Can't exceed MaxDpbSize, which is at most 16. Bigger values would make us buffer absurd amounts of
        // frames
        maxDecFrameBuffering: Math.min(spsMaxNumReorderPics + 1, 16),
        spsMaxSubLayersMinus1,
        spsTemporalIdNestingFlag,
        generalProfileSpace: general_profile_space,
        generalTierFlag: general_tier_flag,
        generalProfileIdc: general_profile_idc,
        generalProfileCompatibilityFlags: general_profile_compatibility_flags,
        generalConstraintIndicatorFlags: general_constraint_indicator_flags,
        generalLevelIdc: general_level_idc,
        chromaFormatIdc,
        bitDepthLumaMinus8,
        bitDepthChromaMinus8,
        minSpatialSegmentationIdc
      };
    } catch (error) {
      Logging._error("Error parsing HEVC SPS:", error);
      return null;
    }
  };
  var extractHevcDecoderConfigurationRecord = (packetData) => {
    try {
      const vpsUnits = [];
      const spsUnits = [];
      const ppsUnits = [];
      const prefixSeiUnits = [];
      const suffixSeiUnits = [];
      const MAX_NAL_UNITS_PER_ARRAY = 65535;
      for (const loc of iterateNalUnitsInAnnexB(packetData)) {
        const nalUnit = packetData.subarray(loc.offset, loc.offset + loc.length);
        const type = extractNalUnitTypeForHevc(nalUnit[0]);
        if (type === HevcNalUnitType.VPS_NUT && vpsUnits.length < MAX_NAL_UNITS_PER_ARRAY) {
          vpsUnits.push(nalUnit);
        } else if (type === HevcNalUnitType.SPS_NUT && spsUnits.length < MAX_NAL_UNITS_PER_ARRAY) {
          spsUnits.push(nalUnit);
        } else if (type === HevcNalUnitType.PPS_NUT && ppsUnits.length < MAX_NAL_UNITS_PER_ARRAY) {
          ppsUnits.push(nalUnit);
        } else if (type === HevcNalUnitType.PREFIX_SEI_NUT && prefixSeiUnits.length < MAX_NAL_UNITS_PER_ARRAY) {
          prefixSeiUnits.push(nalUnit);
        } else if (type === HevcNalUnitType.SUFFIX_SEI_NUT && suffixSeiUnits.length < MAX_NAL_UNITS_PER_ARRAY) {
          suffixSeiUnits.push(nalUnit);
        }
      }
      if (spsUnits.length === 0 || ppsUnits.length === 0)
        return null;
      const spsInfo = parseHevcSps(spsUnits[0]);
      if (!spsInfo)
        return null;
      let parallelismType = 0;
      if (ppsUnits.length > 0) {
        const pps = ppsUnits[0];
        const ppsBitstream = new Bitstream(removeEmulationPreventionBytes(pps));
        ppsBitstream.skipBits(16);
        readExpGolomb(ppsBitstream);
        readExpGolomb(ppsBitstream);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(3);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        readExpGolomb(ppsBitstream);
        readExpGolomb(ppsBitstream);
        readSignedExpGolomb(ppsBitstream);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        if (ppsBitstream.readBits(1)) {
          readExpGolomb(ppsBitstream);
        }
        readSignedExpGolomb(ppsBitstream);
        readSignedExpGolomb(ppsBitstream);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        ppsBitstream.skipBits(1);
        const tiles_enabled_flag = ppsBitstream.readBits(1);
        const entropy_coding_sync_enabled_flag = ppsBitstream.readBits(1);
        if (!tiles_enabled_flag && !entropy_coding_sync_enabled_flag)
          parallelismType = 0;
        else if (tiles_enabled_flag && !entropy_coding_sync_enabled_flag)
          parallelismType = 2;
        else if (!tiles_enabled_flag && entropy_coding_sync_enabled_flag)
          parallelismType = 3;
        else
          parallelismType = 0;
      }
      const arrays = [
        ...vpsUnits.length ? [
          {
            arrayCompleteness: 1,
            nalUnitType: HevcNalUnitType.VPS_NUT,
            nalUnits: vpsUnits
          }
        ] : [],
        ...spsUnits.length ? [
          {
            arrayCompleteness: 1,
            nalUnitType: HevcNalUnitType.SPS_NUT,
            nalUnits: spsUnits
          }
        ] : [],
        ...ppsUnits.length ? [
          {
            arrayCompleteness: 1,
            nalUnitType: HevcNalUnitType.PPS_NUT,
            nalUnits: ppsUnits
          }
        ] : [],
        // "array_completeness is 1 for arrays of all types of parameter sets, and 0 for all other arrays"
        ...prefixSeiUnits.length ? [
          {
            arrayCompleteness: 0,
            nalUnitType: HevcNalUnitType.PREFIX_SEI_NUT,
            nalUnits: prefixSeiUnits
          }
        ] : [],
        ...suffixSeiUnits.length ? [
          {
            arrayCompleteness: 0,
            nalUnitType: HevcNalUnitType.SUFFIX_SEI_NUT,
            nalUnits: suffixSeiUnits
          }
        ] : []
      ];
      const record = {
        configurationVersion: 1,
        generalProfileSpace: spsInfo.generalProfileSpace,
        generalTierFlag: spsInfo.generalTierFlag,
        generalProfileIdc: spsInfo.generalProfileIdc,
        generalProfileCompatibilityFlags: spsInfo.generalProfileCompatibilityFlags,
        generalConstraintIndicatorFlags: spsInfo.generalConstraintIndicatorFlags,
        generalLevelIdc: spsInfo.generalLevelIdc,
        minSpatialSegmentationIdc: spsInfo.minSpatialSegmentationIdc,
        parallelismType,
        chromaFormatIdc: spsInfo.chromaFormatIdc,
        bitDepthLumaMinus8: spsInfo.bitDepthLumaMinus8,
        bitDepthChromaMinus8: spsInfo.bitDepthChromaMinus8,
        avgFrameRate: 0,
        constantFrameRate: 0,
        numTemporalLayers: spsInfo.spsMaxSubLayersMinus1 + 1,
        temporalIdNested: spsInfo.spsTemporalIdNestingFlag,
        lengthSizeMinusOne: 3,
        arrays
      };
      return record;
    } catch (error) {
      Logging._error("Error building HEVC Decoder Configuration Record:", error);
      return null;
    }
  };
  var parseProfileTierLevel = (bitstream, maxNumSubLayersMinus1) => {
    const general_profile_space = bitstream.readBits(2);
    const general_tier_flag = bitstream.readBits(1);
    const general_profile_idc = bitstream.readBits(5);
    let general_profile_compatibility_flags = 0;
    for (let i = 0; i < 32; i++) {
      general_profile_compatibility_flags = general_profile_compatibility_flags << 1 | bitstream.readBits(1);
    }
    const general_constraint_indicator_flags = new Uint8Array(6);
    for (let i = 0; i < 6; i++) {
      general_constraint_indicator_flags[i] = bitstream.readBits(8);
    }
    const general_level_idc = bitstream.readBits(8);
    const sub_layer_profile_present_flag = [];
    const sub_layer_level_present_flag = [];
    for (let i = 0; i < maxNumSubLayersMinus1; i++) {
      sub_layer_profile_present_flag.push(bitstream.readBits(1));
      sub_layer_level_present_flag.push(bitstream.readBits(1));
    }
    if (maxNumSubLayersMinus1 > 0) {
      for (let i = maxNumSubLayersMinus1; i < 8; i++) {
        bitstream.skipBits(2);
      }
    }
    for (let i = 0; i < maxNumSubLayersMinus1; i++) {
      if (sub_layer_profile_present_flag[i])
        bitstream.skipBits(88);
      if (sub_layer_level_present_flag[i])
        bitstream.skipBits(8);
    }
    return {
      general_profile_space,
      general_tier_flag,
      general_profile_idc,
      general_profile_compatibility_flags,
      general_constraint_indicator_flags,
      general_level_idc
    };
  };
  var skipScalingListData = (bitstream) => {
    for (let sizeId = 0; sizeId < 4; sizeId++) {
      for (let matrixId = 0; matrixId < (sizeId === 3 ? 2 : 6); matrixId++) {
        const scaling_list_pred_mode_flag = bitstream.readBits(1);
        if (!scaling_list_pred_mode_flag) {
          readExpGolomb(bitstream);
        } else {
          const coefNum = Math.min(64, 1 << 4 + (sizeId << 1));
          if (sizeId > 1) {
            readSignedExpGolomb(bitstream);
          }
          for (let i = 0; i < coefNum; i++) {
            readSignedExpGolomb(bitstream);
          }
        }
      }
    }
  };
  var skipAllStRefPicSets = (bitstream, num_short_term_ref_pic_sets) => {
    const NumDeltaPocs = [];
    for (let stRpsIdx = 0; stRpsIdx < num_short_term_ref_pic_sets; stRpsIdx++) {
      NumDeltaPocs[stRpsIdx] = skipStRefPicSet(bitstream, stRpsIdx, num_short_term_ref_pic_sets, NumDeltaPocs);
    }
  };
  var skipStRefPicSet = (bitstream, stRpsIdx, num_short_term_ref_pic_sets, NumDeltaPocs) => {
    let NumDeltaPocsThis = 0;
    let inter_ref_pic_set_prediction_flag = 0;
    let RefRpsIdx = 0;
    if (stRpsIdx !== 0) {
      inter_ref_pic_set_prediction_flag = bitstream.readBits(1);
    }
    if (inter_ref_pic_set_prediction_flag) {
      if (stRpsIdx === num_short_term_ref_pic_sets) {
        const delta_idx_minus1 = readExpGolomb(bitstream);
        RefRpsIdx = stRpsIdx - (delta_idx_minus1 + 1);
      } else {
        RefRpsIdx = stRpsIdx - 1;
      }
      bitstream.readBits(1);
      readExpGolomb(bitstream);
      const numDelta = NumDeltaPocs[RefRpsIdx] ?? 0;
      for (let j = 0; j <= numDelta; j++) {
        const used_by_curr_pic_flag = bitstream.readBits(1);
        const use_delta_flag = used_by_curr_pic_flag || bitstream.readBits(1);
        if (use_delta_flag) {
          NumDeltaPocsThis++;
        }
      }
    } else {
      const num_negative_pics = readExpGolomb(bitstream);
      const num_positive_pics = readExpGolomb(bitstream);
      for (let i = 0; i < num_negative_pics; i++) {
        readExpGolomb(bitstream);
        bitstream.readBits(1);
      }
      for (let i = 0; i < num_positive_pics; i++) {
        readExpGolomb(bitstream);
        bitstream.readBits(1);
      }
      NumDeltaPocsThis = num_negative_pics + num_positive_pics;
    }
    return NumDeltaPocsThis;
  };
  var parseHevcVui = (bitstream, sps_max_sub_layers_minus1) => {
    let colourPrimaries = 2;
    let transferCharacteristics = 2;
    let matrixCoefficients = 2;
    let fullRangeFlag = 0;
    let minSpatialSegmentationIdc = 0;
    let pixelAspectRatio = { num: 1, den: 1 };
    if (bitstream.readBits(1)) {
      const aspect_ratio_idc = bitstream.readBits(8);
      if (aspect_ratio_idc === 255) {
        pixelAspectRatio = {
          num: bitstream.readBits(16),
          den: bitstream.readBits(16)
        };
      } else {
        const aspectRatio = AVC_HEVC_ASPECT_RATIO_IDC_TABLE[aspect_ratio_idc];
        if (aspectRatio) {
          pixelAspectRatio = aspectRatio;
        }
      }
    }
    if (bitstream.readBits(1)) {
      bitstream.readBits(1);
    }
    if (bitstream.readBits(1)) {
      bitstream.readBits(3);
      fullRangeFlag = bitstream.readBits(1);
      if (bitstream.readBits(1)) {
        colourPrimaries = bitstream.readBits(8);
        transferCharacteristics = bitstream.readBits(8);
        matrixCoefficients = bitstream.readBits(8);
      }
    }
    if (bitstream.readBits(1)) {
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
    }
    bitstream.readBits(1);
    bitstream.readBits(1);
    bitstream.readBits(1);
    if (bitstream.readBits(1)) {
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
    }
    if (bitstream.readBits(1)) {
      bitstream.readBits(32);
      bitstream.readBits(32);
      if (bitstream.readBits(1)) {
        readExpGolomb(bitstream);
      }
      if (bitstream.readBits(1)) {
        skipHevcHrdParameters(bitstream, true, sps_max_sub_layers_minus1);
      }
    }
    if (bitstream.readBits(1)) {
      bitstream.readBits(1);
      bitstream.readBits(1);
      bitstream.readBits(1);
      minSpatialSegmentationIdc = readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
    }
    return {
      pixelAspectRatio,
      colourPrimaries,
      transferCharacteristics,
      matrixCoefficients,
      fullRangeFlag,
      minSpatialSegmentationIdc
    };
  };
  var skipHevcHrdParameters = (bitstream, commonInfPresentFlag, maxNumSubLayersMinus1) => {
    let nal_hrd_parameters_present_flag = false;
    let vcl_hrd_parameters_present_flag = false;
    let sub_pic_hrd_params_present_flag = false;
    if (commonInfPresentFlag) {
      nal_hrd_parameters_present_flag = bitstream.readBits(1) === 1;
      vcl_hrd_parameters_present_flag = bitstream.readBits(1) === 1;
      if (nal_hrd_parameters_present_flag || vcl_hrd_parameters_present_flag) {
        sub_pic_hrd_params_present_flag = bitstream.readBits(1) === 1;
        if (sub_pic_hrd_params_present_flag) {
          bitstream.readBits(8);
          bitstream.readBits(5);
          bitstream.readBits(1);
          bitstream.readBits(5);
        }
        bitstream.readBits(4);
        bitstream.readBits(4);
        if (sub_pic_hrd_params_present_flag) {
          bitstream.readBits(4);
        }
        bitstream.readBits(5);
        bitstream.readBits(5);
        bitstream.readBits(5);
      }
    }
    for (let i = 0; i <= maxNumSubLayersMinus1; i++) {
      const fixed_pic_rate_general_flag = bitstream.readBits(1) === 1;
      let fixed_pic_rate_within_cvs_flag = true;
      if (!fixed_pic_rate_general_flag) {
        fixed_pic_rate_within_cvs_flag = bitstream.readBits(1) === 1;
      }
      let low_delay_hrd_flag = false;
      if (fixed_pic_rate_within_cvs_flag) {
        readExpGolomb(bitstream);
      } else {
        low_delay_hrd_flag = bitstream.readBits(1) === 1;
      }
      let CpbCnt = 1;
      if (!low_delay_hrd_flag) {
        const cpb_cnt_minus1 = readExpGolomb(bitstream);
        CpbCnt = cpb_cnt_minus1 + 1;
      }
      if (nal_hrd_parameters_present_flag) {
        skipSubLayerHrdParameters(bitstream, CpbCnt, sub_pic_hrd_params_present_flag);
      }
      if (vcl_hrd_parameters_present_flag) {
        skipSubLayerHrdParameters(bitstream, CpbCnt, sub_pic_hrd_params_present_flag);
      }
    }
  };
  var skipSubLayerHrdParameters = (bitstream, CpbCnt, sub_pic_hrd_params_present_flag) => {
    for (let i = 0; i < CpbCnt; i++) {
      readExpGolomb(bitstream);
      readExpGolomb(bitstream);
      if (sub_pic_hrd_params_present_flag) {
        readExpGolomb(bitstream);
        readExpGolomb(bitstream);
      }
      bitstream.readBits(1);
    }
  };
  var serializeHevcDecoderConfigurationRecord = (record) => {
    const bytes2 = [];
    bytes2.push(record.configurationVersion);
    bytes2.push((record.generalProfileSpace & 3) << 6 | (record.generalTierFlag & 1) << 5 | record.generalProfileIdc & 31);
    bytes2.push(record.generalProfileCompatibilityFlags >>> 24 & 255);
    bytes2.push(record.generalProfileCompatibilityFlags >>> 16 & 255);
    bytes2.push(record.generalProfileCompatibilityFlags >>> 8 & 255);
    bytes2.push(record.generalProfileCompatibilityFlags & 255);
    bytes2.push(...record.generalConstraintIndicatorFlags);
    bytes2.push(record.generalLevelIdc & 255);
    bytes2.push(240 | record.minSpatialSegmentationIdc >> 8 & 15);
    bytes2.push(record.minSpatialSegmentationIdc & 255);
    bytes2.push(252 | record.parallelismType & 3);
    bytes2.push(252 | record.chromaFormatIdc & 3);
    bytes2.push(248 | record.bitDepthLumaMinus8 & 7);
    bytes2.push(248 | record.bitDepthChromaMinus8 & 7);
    bytes2.push(record.avgFrameRate >> 8 & 255);
    bytes2.push(record.avgFrameRate & 255);
    bytes2.push((record.constantFrameRate & 3) << 6 | (record.numTemporalLayers & 7) << 3 | (record.temporalIdNested & 1) << 2 | record.lengthSizeMinusOne & 3);
    bytes2.push(record.arrays.length & 255);
    for (const arr of record.arrays) {
      bytes2.push((arr.arrayCompleteness & 1) << 7 | 0 << 6 | arr.nalUnitType & 63);
      bytes2.push(arr.nalUnits.length >> 8 & 255);
      bytes2.push(arr.nalUnits.length & 255);
      for (const nal of arr.nalUnits) {
        bytes2.push(nal.length >> 8 & 255);
        bytes2.push(nal.length & 255);
        for (let i = 0; i < nal.length; i++) {
          bytes2.push(nal[i]);
        }
      }
    }
    return new Uint8Array(bytes2);
  };
  var deserializeHevcDecoderConfigurationRecord = (data) => {
    try {
      const view2 = toDataView(data);
      let offset = 0;
      const configurationVersion = view2.getUint8(offset++);
      const byte1 = view2.getUint8(offset++);
      const generalProfileSpace = byte1 >> 6 & 3;
      const generalTierFlag = byte1 >> 5 & 1;
      const generalProfileIdc = byte1 & 31;
      const generalProfileCompatibilityFlags = view2.getUint32(offset, false);
      offset += 4;
      const generalConstraintIndicatorFlags = data.subarray(offset, offset + 6);
      offset += 6;
      const generalLevelIdc = view2.getUint8(offset++);
      const minSpatialSegmentationIdc = (view2.getUint8(offset++) & 15) << 8 | view2.getUint8(offset++);
      const parallelismType = view2.getUint8(offset++) & 3;
      const chromaFormatIdc = view2.getUint8(offset++) & 3;
      const bitDepthLumaMinus8 = view2.getUint8(offset++) & 7;
      const bitDepthChromaMinus8 = view2.getUint8(offset++) & 7;
      const avgFrameRate = view2.getUint16(offset, false);
      offset += 2;
      const byte21 = view2.getUint8(offset++);
      const constantFrameRate = byte21 >> 6 & 3;
      const numTemporalLayers = byte21 >> 3 & 7;
      const temporalIdNested = byte21 >> 2 & 1;
      const lengthSizeMinusOne = byte21 & 3;
      const numOfArrays = view2.getUint8(offset++);
      const arrays = [];
      for (let i = 0; i < numOfArrays; i++) {
        const arrByte = view2.getUint8(offset++);
        const arrayCompleteness = arrByte >> 7 & 1;
        const nalUnitType = arrByte & 63;
        const numNalus = view2.getUint16(offset, false);
        offset += 2;
        const nalUnits = [];
        for (let j = 0; j < numNalus; j++) {
          const nalUnitLength = view2.getUint16(offset, false);
          offset += 2;
          nalUnits.push(data.subarray(offset, offset + nalUnitLength));
          offset += nalUnitLength;
        }
        arrays.push({
          arrayCompleteness,
          nalUnitType,
          nalUnits
        });
      }
      return {
        configurationVersion,
        generalProfileSpace,
        generalTierFlag,
        generalProfileIdc,
        generalProfileCompatibilityFlags,
        generalConstraintIndicatorFlags,
        generalLevelIdc,
        minSpatialSegmentationIdc,
        parallelismType,
        chromaFormatIdc,
        bitDepthLumaMinus8,
        bitDepthChromaMinus8,
        avgFrameRate,
        constantFrameRate,
        numTemporalLayers,
        temporalIdNested,
        lengthSizeMinusOne,
        arrays
      };
    } catch (error) {
      Logging._error("Error deserializing HEVC Decoder Configuration Record:", error);
      return null;
    }
  };
  var HevcNaluOrderState;
  (function(HevcNaluOrderState2) {
    HevcNaluOrderState2[HevcNaluOrderState2["audAllowed"] = 0] = "audAllowed";
    HevcNaluOrderState2[HevcNaluOrderState2["beforeFirstVcl"] = 1] = "beforeFirstVcl";
    HevcNaluOrderState2[HevcNaluOrderState2["afterFirstVcl"] = 2] = "afterFirstVcl";
    HevcNaluOrderState2[HevcNaluOrderState2["eoBitstreamAllowed"] = 3] = "eoBitstreamAllowed";
    HevcNaluOrderState2[HevcNaluOrderState2["noMoreDataAllowed"] = 4] = "noMoreDataAllowed";
  })(HevcNaluOrderState || (HevcNaluOrderState = {}));
  var VP9_COLOR_SPACE_TABLE = {
    1: { colourPrimaries: 5, transferCharacteristics: 6, matrixCoefficients: 5 },
    // CS_BT_601
    2: { colourPrimaries: 1, transferCharacteristics: 1, matrixCoefficients: 1 },
    // CS_BT_709
    3: { colourPrimaries: 6, transferCharacteristics: 6, matrixCoefficients: 6 },
    // CS_SMPTE_170
    4: { colourPrimaries: 7, transferCharacteristics: 7, matrixCoefficients: 7 },
    // CS_SMPTE_240
    5: { colourPrimaries: 9, transferCharacteristics: 14, matrixCoefficients: 9 },
    // CS_BT_2020
    7: { colourPrimaries: 1, transferCharacteristics: 13, matrixCoefficients: 0 }
    // CS_RGB (sRGB)
  };
  var extractVp9CodecInfoFromPacket = (packet) => {
    const bitstream = new Bitstream(packet);
    const frameMarker = bitstream.readBits(2);
    if (frameMarker !== 2) {
      return null;
    }
    const profileLowBit = bitstream.readBits(1);
    const profileHighBit = bitstream.readBits(1);
    const profile = (profileHighBit << 1) + profileLowBit;
    if (profile === 3) {
      bitstream.skipBits(1);
    }
    const showExistingFrame = bitstream.readBits(1);
    if (showExistingFrame === 1) {
      return null;
    }
    const frameType = bitstream.readBits(1);
    if (frameType !== 0) {
      return null;
    }
    bitstream.skipBits(2);
    const syncCode = bitstream.readBits(24);
    if (syncCode !== 4817730) {
      return null;
    }
    let bitDepth = 8;
    if (profile >= 2) {
      const tenOrTwelveBit = bitstream.readBits(1);
      bitDepth = tenOrTwelveBit ? 12 : 10;
    }
    const colorSpace = bitstream.readBits(3);
    let chromaSubsampling = 0;
    let videoFullRangeFlag = 0;
    if (colorSpace !== 7) {
      const colorRange = bitstream.readBits(1);
      videoFullRangeFlag = colorRange;
      if (profile === 1 || profile === 3) {
        const subsamplingX = bitstream.readBits(1);
        const subsamplingY = bitstream.readBits(1);
        chromaSubsampling = !subsamplingX && !subsamplingY ? 3 : subsamplingX && !subsamplingY ? 2 : 1;
        bitstream.skipBits(1);
      } else {
        chromaSubsampling = 1;
      }
    } else {
      chromaSubsampling = 3;
      videoFullRangeFlag = 1;
      if (profile === 1 || profile === 3) {
        bitstream.skipBits(1);
      }
    }
    const widthMinusOne = bitstream.readBits(16);
    const heightMinusOne = bitstream.readBits(16);
    const width = widthMinusOne + 1;
    const height = heightMinusOne + 1;
    const pictureSize = width * height;
    let level = last(VP9_LEVEL_TABLE).level;
    for (const entry of VP9_LEVEL_TABLE) {
      if (pictureSize <= entry.maxPictureSize) {
        level = entry.level;
        break;
      }
    }
    const colorSpaceValues = VP9_COLOR_SPACE_TABLE[colorSpace];
    const colourPrimaries = colorSpaceValues?.colourPrimaries ?? 2;
    const transferCharacteristics = colorSpaceValues?.transferCharacteristics ?? 2;
    const matrixCoefficients = colorSpaceValues?.matrixCoefficients ?? 2;
    return {
      profile,
      level,
      bitDepth,
      chromaSubsampling,
      videoFullRangeFlag,
      colourPrimaries,
      transferCharacteristics,
      matrixCoefficients
    };
  };
  var vp9CodecInfoHasColorInfo = (info) => {
    return info.colourPrimaries !== 2 || info.transferCharacteristics !== 2 || info.matrixCoefficients !== 2;
  };
  var iterateAv1PacketObus = function* (packet) {
    const bitstream = new Bitstream(packet);
    const readLeb128 = () => {
      let value = 0;
      for (let i = 0; i < 8; i++) {
        const byte = bitstream.readAlignedByte();
        value += (byte & 127) * 2 ** (i * 7);
        if (!(byte & 128)) {
          break;
        }
        if (i === 7 && byte & 128) {
          return null;
        }
      }
      if (value > 2 ** 32 - 1) {
        return null;
      }
      return value;
    };
    while (bitstream.getBitsLeft() >= 8) {
      bitstream.skipBits(1);
      const obuType = bitstream.readBits(4);
      const obuExtension = bitstream.readBits(1);
      const obuHasSizeField = bitstream.readBits(1);
      bitstream.skipBits(1);
      if (obuExtension) {
        bitstream.skipBits(8);
      }
      let obuSize;
      if (obuHasSizeField) {
        const obuSizeValue = readLeb128();
        if (obuSizeValue === null)
          return;
        obuSize = obuSizeValue;
      } else {
        obuSize = Math.floor(bitstream.getBitsLeft() / 8);
      }
      assert(bitstream.pos % 8 === 0);
      yield {
        type: obuType,
        data: packet.subarray(bitstream.pos / 8, bitstream.pos / 8 + obuSize)
      };
      bitstream.skipBits(obuSize * 8);
    }
  };
  var extractAv1CodecInfoFromPacket = (packet) => {
    for (const { type, data } of iterateAv1PacketObus(packet)) {
      if (type !== 1) {
        continue;
      }
      const bitstream = new Bitstream(data);
      const seqProfile = bitstream.readBits(3);
      const stillPicture = bitstream.readBits(1);
      const reducedStillPictureHeader = bitstream.readBits(1);
      let seqLevel = 0;
      let seqTier = 0;
      let bufferDelayLengthMinus1 = 0;
      if (reducedStillPictureHeader) {
        seqLevel = bitstream.readBits(5);
      } else {
        const timingInfoPresentFlag = bitstream.readBits(1);
        let decoderModelInfoPresentFlag = 0;
        if (timingInfoPresentFlag) {
          bitstream.skipBits(32);
          bitstream.skipBits(32);
          const equalPictureInterval = bitstream.readBits(1);
          if (equalPictureInterval) {
            let leadingZeros = 0;
            while (leadingZeros < 32 && !bitstream.readBits(1)) {
              leadingZeros++;
            }
            if (leadingZeros < 32) {
              bitstream.skipBits(leadingZeros);
            }
          }
          decoderModelInfoPresentFlag = bitstream.readBits(1);
          if (decoderModelInfoPresentFlag) {
            bufferDelayLengthMinus1 = bitstream.readBits(5);
            bitstream.skipBits(32);
            bitstream.skipBits(5);
            bitstream.skipBits(5);
          }
        }
        const initialDisplayDelayPresentFlag = bitstream.readBits(1);
        const operatingPointsCntMinus1 = bitstream.readBits(5);
        for (let i = 0; i <= operatingPointsCntMinus1; i++) {
          bitstream.skipBits(12);
          const seqLevelIdx = bitstream.readBits(5);
          if (i === 0) {
            seqLevel = seqLevelIdx;
          }
          if (seqLevelIdx > 7) {
            const seqTierTemp = bitstream.readBits(1);
            if (i === 0) {
              seqTier = seqTierTemp;
            }
          }
          if (decoderModelInfoPresentFlag) {
            const decoderModelPresentForThisOp = bitstream.readBits(1);
            if (decoderModelPresentForThisOp) {
              const n = bufferDelayLengthMinus1 + 1;
              bitstream.skipBits(n);
              bitstream.skipBits(n);
              bitstream.skipBits(1);
            }
          }
          if (initialDisplayDelayPresentFlag) {
            const initialDisplayDelayPresentForThisOp = bitstream.readBits(1);
            if (initialDisplayDelayPresentForThisOp) {
              bitstream.skipBits(4);
            }
          }
        }
      }
      const frameWidthBitsMinus1 = bitstream.readBits(4);
      const frameHeightBitsMinus1 = bitstream.readBits(4);
      const n1 = frameWidthBitsMinus1 + 1;
      bitstream.skipBits(n1);
      const n2 = frameHeightBitsMinus1 + 1;
      bitstream.skipBits(n2);
      let frameIdNumbersPresentFlag = 0;
      if (reducedStillPictureHeader) {
        frameIdNumbersPresentFlag = 0;
      } else {
        frameIdNumbersPresentFlag = bitstream.readBits(1);
      }
      if (frameIdNumbersPresentFlag) {
        bitstream.skipBits(4);
        bitstream.skipBits(3);
      }
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      if (!reducedStillPictureHeader) {
        bitstream.skipBits(1);
        bitstream.skipBits(1);
        bitstream.skipBits(1);
        bitstream.skipBits(1);
        const enableOrderHint = bitstream.readBits(1);
        if (enableOrderHint) {
          bitstream.skipBits(1);
          bitstream.skipBits(1);
        }
        const seqChooseScreenContentTools = bitstream.readBits(1);
        let seqForceScreenContentTools = 0;
        if (seqChooseScreenContentTools) {
          seqForceScreenContentTools = 2;
        } else {
          seqForceScreenContentTools = bitstream.readBits(1);
        }
        if (seqForceScreenContentTools > 0) {
          const seqChooseIntegerMv = bitstream.readBits(1);
          if (!seqChooseIntegerMv) {
            bitstream.skipBits(1);
          }
        }
        if (enableOrderHint) {
          bitstream.skipBits(3);
        }
      }
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      const highBitdepth = bitstream.readBits(1);
      let bitDepth = 8;
      if (seqProfile === 2 && highBitdepth) {
        const twelveBit = bitstream.readBits(1);
        bitDepth = twelveBit ? 12 : 10;
      } else if (seqProfile <= 2) {
        bitDepth = highBitdepth ? 10 : 8;
      }
      let monochrome = 0;
      if (seqProfile !== 1) {
        monochrome = bitstream.readBits(1);
      }
      let colourPrimaries = 2;
      let transferCharacteristics = 2;
      let matrixCoefficients = 2;
      const colorDescriptionPresentFlag = bitstream.readBits(1);
      if (colorDescriptionPresentFlag) {
        colourPrimaries = bitstream.readBits(8);
        transferCharacteristics = bitstream.readBits(8);
        matrixCoefficients = bitstream.readBits(8);
      }
      let videoFullRangeFlag = 0;
      let chromaSubsamplingX = 1;
      let chromaSubsamplingY = 1;
      let chromaSamplePosition = 0;
      if (monochrome) {
        videoFullRangeFlag = bitstream.readBits(1);
      } else if (colourPrimaries === 1 && transferCharacteristics === 13 && matrixCoefficients === 0) {
        videoFullRangeFlag = 1;
        chromaSubsamplingX = 0;
        chromaSubsamplingY = 0;
      } else {
        videoFullRangeFlag = bitstream.readBits(1);
        if (seqProfile === 0) {
          chromaSubsamplingX = 1;
          chromaSubsamplingY = 1;
        } else if (seqProfile === 1) {
          chromaSubsamplingX = 0;
          chromaSubsamplingY = 0;
        } else {
          if (bitDepth === 12) {
            chromaSubsamplingX = bitstream.readBits(1);
            chromaSubsamplingY = chromaSubsamplingX ? bitstream.readBits(1) : 0;
          } else {
            chromaSubsamplingX = 1;
            chromaSubsamplingY = 0;
          }
        }
        if (chromaSubsamplingX && chromaSubsamplingY) {
          chromaSamplePosition = bitstream.readBits(2);
        }
      }
      return {
        profile: seqProfile,
        level: seqLevel,
        tier: seqTier,
        bitDepth,
        monochrome,
        chromaSubsamplingX,
        chromaSubsamplingY,
        chromaSamplePosition,
        videoFullRangeFlag,
        colourPrimaries,
        transferCharacteristics,
        matrixCoefficients
      };
    }
    return null;
  };
  var av1CodecInfoHasColorInfo = (info) => {
    return info.colourPrimaries !== 2 || info.transferCharacteristics !== 2 || info.matrixCoefficients !== 2;
  };
  var extractProresCodecInfoFromPacket = (packet) => {
    const frameHeaderStart = 8;
    if (packet.length < frameHeaderStart + 20) {
      return null;
    }
    const view2 = toDataView(packet);
    if (view2.getUint32(4) !== 1768124518) {
      return null;
    }
    const headerSize = view2.getUint16(frameHeaderStart);
    if (headerSize < 20) {
      return null;
    }
    return {
      fullRange: false,
      // ProRes is always limited range
      colourPrimaries: view2.getUint8(frameHeaderStart + 14),
      transferCharacteristics: view2.getUint8(frameHeaderStart + 15),
      matrixCoefficients: view2.getUint8(frameHeaderStart + 16)
    };
  };
  var parseOpusIdentificationHeader = (bytes2) => {
    if (bytes2.byteLength < 19) {
      throw new Error("Invalid Opus identification header: too short.");
    }
    const view2 = toDataView(bytes2);
    const outputChannelCount = view2.getUint8(9);
    const preSkip = view2.getUint16(10, true);
    const inputSampleRate = view2.getUint32(12, true);
    const outputGain = view2.getInt16(16, true);
    const channelMappingFamily = view2.getUint8(18);
    let channelMappingTable = null;
    if (channelMappingFamily) {
      channelMappingTable = bytes2.subarray(19);
    }
    return {
      outputChannelCount,
      preSkip,
      inputSampleRate,
      outputGain,
      channelMappingFamily,
      channelMappingTable
    };
  };
  var OPUS_FRAME_DURATION_TABLE = [
    480,
    960,
    1920,
    2880,
    480,
    960,
    1920,
    2880,
    480,
    960,
    1920,
    2880,
    480,
    960,
    480,
    960,
    120,
    240,
    480,
    960,
    120,
    240,
    480,
    960,
    120,
    240,
    480,
    960,
    120,
    240,
    480,
    960
  ];
  var parseOpusTocByte = (packet) => {
    const config = packet[0] >> 3;
    const code = packet[0] & 3;
    let frameCount;
    if (code === 0) {
      frameCount = 1;
    } else if (code === 1 || code === 2) {
      frameCount = 2;
    } else {
      frameCount = packet[1] & 63;
    }
    return {
      durationInSamples: OPUS_FRAME_DURATION_TABLE[config] * frameCount
    };
  };
  var determineVideoPacketType = (codec, decoderConfig, packetData) => {
    switch (codec) {
      case "avc":
        {
          for (const loc of iterateAvcNalUnits(packetData, decoderConfig)) {
            const nalTypeByte = packetData[loc.offset];
            const type = extractNalUnitTypeForAvc(nalTypeByte);
            if (type >= AvcNalUnitType.NON_IDR_SLICE && type <= AvcNalUnitType.SLICE_DPC) {
              return "delta";
            }
            if (type === AvcNalUnitType.IDR) {
              return "key";
            }
            if (type === AvcNalUnitType.SEI && !isChromium()) {
              const nalUnit = packetData.subarray(loc.offset, loc.offset + loc.length);
              const bytes2 = removeEmulationPreventionBytes(nalUnit);
              let pos = 1;
              do {
                let payloadType = 0;
                while (true) {
                  const nextByte = bytes2[pos++];
                  if (nextByte === void 0)
                    break;
                  payloadType += nextByte;
                  if (nextByte < 255) {
                    break;
                  }
                }
                let payloadSize = 0;
                while (true) {
                  const nextByte = bytes2[pos++];
                  if (nextByte === void 0)
                    break;
                  payloadSize += nextByte;
                  if (nextByte < 255) {
                    break;
                  }
                }
                const PAYLOAD_TYPE_RECOVERY_POINT = 6;
                if (payloadType === PAYLOAD_TYPE_RECOVERY_POINT) {
                  const bitstream = new Bitstream(bytes2);
                  bitstream.pos = 8 * pos;
                  let recoveryFrameCount = -1;
                  try {
                    recoveryFrameCount = readExpGolomb(bitstream);
                  } catch {
                  }
                  const exactMatchFlag = bitstream.readBits(1);
                  if (recoveryFrameCount === 0 && exactMatchFlag === 1) {
                    return "key";
                  }
                }
                pos += payloadSize;
              } while (pos < bytes2.length - 1);
            }
          }
          return "delta";
        }
        ;
      case "hevc":
        {
          for (const loc of iterateHevcNalUnits(packetData, decoderConfig)) {
            const type = extractNalUnitTypeForHevc(packetData[loc.offset]);
            if (type < HevcNalUnitType.BLA_W_LP) {
              return "delta";
            }
            if (type <= HevcNalUnitType.RSV_IRAP_VCL23) {
              return "key";
            }
          }
          return "delta";
        }
        ;
      case "vp8":
        {
          const frameType = packetData[0] & 1;
          return frameType === 0 ? "key" : "delta";
        }
        ;
      case "vp9":
        {
          const bitstream = new Bitstream(packetData);
          if (bitstream.readBits(2) !== 2) {
            return null;
          }
          ;
          const profileLowBit = bitstream.readBits(1);
          const profileHighBit = bitstream.readBits(1);
          const profile = (profileHighBit << 1) + profileLowBit;
          if (profile === 3) {
            bitstream.skipBits(1);
          }
          const showExistingFrame = bitstream.readBits(1);
          if (showExistingFrame) {
            return null;
          }
          const frameType = bitstream.readBits(1);
          return frameType === 0 ? "key" : "delta";
        }
        ;
      case "av1":
        {
          let reducedStillPictureHeader = false;
          for (const { type, data } of iterateAv1PacketObus(packetData)) {
            if (type === 1) {
              const bitstream = new Bitstream(data);
              bitstream.skipBits(4);
              reducedStillPictureHeader = !!bitstream.readBits(1);
            } else if (type === 3 || type === 6 || type === 7) {
              if (reducedStillPictureHeader) {
                return "key";
              }
              const bitstream = new Bitstream(data);
              const showExistingFrame = bitstream.readBits(1);
              if (showExistingFrame) {
                return null;
              }
              const frameType = bitstream.readBits(2);
              const showFrame = bitstream.readBits(1);
              return frameType === 0 && showFrame === 1 ? "key" : "delta";
            }
          }
          return null;
        }
        ;
      case "prores":
        {
          return "key";
        }
        ;
      default:
        {
          assertNever(codec);
          assert(false);
        }
        ;
    }
  };
  var determineAudioPacketType = (codec, packetData) => {
    if (codec === "truehd") {
      const syncWord = packetData.byteLength >= 8 ? toDataView(packetData).getUint32(4) : null;
      return syncWord === TRUEHD_MAJOR_SYNC_WORD ? "key" : "delta";
    } else {
      return "key";
    }
  };
  var FlacBlockType;
  (function(FlacBlockType2) {
    FlacBlockType2[FlacBlockType2["STREAMINFO"] = 0] = "STREAMINFO";
    FlacBlockType2[FlacBlockType2["VORBIS_COMMENT"] = 4] = "VORBIS_COMMENT";
    FlacBlockType2[FlacBlockType2["PICTURE"] = 6] = "PICTURE";
  })(FlacBlockType || (FlacBlockType = {}));
  var AC3_ACMOD_CHANNEL_COUNTS = [2, 1, 2, 3, 3, 4, 4, 5];
  var parseAc3SyncFrame = (data) => {
    if (data.length < 7) {
      return null;
    }
    if (data[0] !== 11 || data[1] !== 119) {
      return null;
    }
    const bitstream = new Bitstream(data);
    bitstream.skipBits(16);
    bitstream.skipBits(16);
    const fscod = bitstream.readBits(2);
    if (fscod === 3) {
      return null;
    }
    const frmsizecod = bitstream.readBits(6);
    const bsid = bitstream.readBits(5);
    if (bsid > 8) {
      return null;
    }
    const bsmod = bitstream.readBits(3);
    const acmod = bitstream.readBits(3);
    if ((acmod & 1) !== 0 && acmod !== 1) {
      bitstream.skipBits(2);
    }
    if ((acmod & 4) !== 0) {
      bitstream.skipBits(2);
    }
    if (acmod === 2) {
      bitstream.skipBits(2);
    }
    const lfeon = bitstream.readBits(1);
    const bitRateCode = Math.floor(frmsizecod / 2);
    return { fscod, bsid, bsmod, acmod, lfeon, bitRateCode };
  };
  var AC3_FRAME_SIZES = [
    // frmsizecod, [48kHz, 44.1kHz, 32kHz] in bytes
    64 * 2,
    69 * 2,
    96 * 2,
    64 * 2,
    70 * 2,
    96 * 2,
    80 * 2,
    87 * 2,
    120 * 2,
    80 * 2,
    88 * 2,
    120 * 2,
    96 * 2,
    104 * 2,
    144 * 2,
    96 * 2,
    105 * 2,
    144 * 2,
    112 * 2,
    121 * 2,
    168 * 2,
    112 * 2,
    122 * 2,
    168 * 2,
    128 * 2,
    139 * 2,
    192 * 2,
    128 * 2,
    140 * 2,
    192 * 2,
    160 * 2,
    174 * 2,
    240 * 2,
    160 * 2,
    175 * 2,
    240 * 2,
    192 * 2,
    208 * 2,
    288 * 2,
    192 * 2,
    209 * 2,
    288 * 2,
    224 * 2,
    243 * 2,
    336 * 2,
    224 * 2,
    244 * 2,
    336 * 2,
    256 * 2,
    278 * 2,
    384 * 2,
    256 * 2,
    279 * 2,
    384 * 2,
    320 * 2,
    348 * 2,
    480 * 2,
    320 * 2,
    349 * 2,
    480 * 2,
    384 * 2,
    417 * 2,
    576 * 2,
    384 * 2,
    418 * 2,
    576 * 2,
    448 * 2,
    487 * 2,
    672 * 2,
    448 * 2,
    488 * 2,
    672 * 2,
    512 * 2,
    557 * 2,
    768 * 2,
    512 * 2,
    558 * 2,
    768 * 2,
    640 * 2,
    696 * 2,
    960 * 2,
    640 * 2,
    697 * 2,
    960 * 2,
    768 * 2,
    835 * 2,
    1152 * 2,
    768 * 2,
    836 * 2,
    1152 * 2,
    896 * 2,
    975 * 2,
    1344 * 2,
    896 * 2,
    976 * 2,
    1344 * 2,
    1024 * 2,
    1114 * 2,
    1536 * 2,
    1024 * 2,
    1115 * 2,
    1536 * 2,
    1152 * 2,
    1253 * 2,
    1728 * 2,
    1152 * 2,
    1254 * 2,
    1728 * 2,
    1280 * 2,
    1393 * 2,
    1920 * 2,
    1280 * 2,
    1394 * 2,
    1920 * 2
  ];
  var AC3_REGISTRATION_DESCRIPTOR = new Uint8Array([5, 4, 65, 67, 45, 51]);
  var EAC3_REGISTRATION_DESCRIPTOR = new Uint8Array([5, 4, 69, 65, 67, 51]);
  var EAC3_NUMBLKS_TABLE = [1, 2, 3, 6];
  var parseEac3SyncFrame = (data) => {
    if (data.length < 6) {
      return null;
    }
    if (data[0] !== 11 || data[1] !== 119) {
      return null;
    }
    const bitstream = new Bitstream(data);
    bitstream.skipBits(16);
    const strmtyp = bitstream.readBits(2);
    bitstream.skipBits(3);
    if (strmtyp !== 0 && strmtyp !== 2) {
      return null;
    }
    const frmsiz = bitstream.readBits(11);
    const fscod = bitstream.readBits(2);
    let fscod2 = 0;
    let numblkscod;
    if (fscod === 3) {
      fscod2 = bitstream.readBits(2);
      numblkscod = 3;
    } else {
      numblkscod = bitstream.readBits(2);
    }
    const acmod = bitstream.readBits(3);
    const lfeon = bitstream.readBits(1);
    const bsid = bitstream.readBits(5);
    if (bsid < 11 || bsid > 16) {
      return null;
    }
    const numblks = EAC3_NUMBLKS_TABLE[numblkscod];
    let fs;
    if (fscod < 3) {
      fs = AC3_SAMPLE_RATES[fscod] / 1e3;
    } else {
      fs = EAC3_REDUCED_SAMPLE_RATES[fscod2] / 1e3;
    }
    const dataRate = Math.round((frmsiz + 1) * fs / (numblks * 16));
    const bsmod = 0;
    let numDepSub = 0;
    let chanLoc = 0;
    let offset = 2 * (frmsiz + 1);
    while (offset + 2 <= data.length) {
      bitstream.seekToByte(offset);
      if (bitstream.readBits(16) !== 2935 || bitstream.readBits(2) !== 1) {
        break;
      }
      bitstream.skipBits(3);
      const dependentFrmsiz = bitstream.readBits(11);
      bitstream.skipBits(2 + 2);
      const dependentAcmod = bitstream.readBits(3);
      bitstream.skipBits(1 + 5 + 5);
      if (bitstream.readBits(1)) {
        bitstream.skipBits(8);
      }
      if (dependentAcmod === 0) {
        bitstream.skipBits(5);
        if (bitstream.readBits(1)) {
          bitstream.skipBits(8);
        }
      }
      if (bitstream.readBits(1)) {
        const chanmap = bitstream.readBits(16);
        for (let i = 0; i < 8; i++) {
          if (chanmap & 1 << 10 - i) {
            chanLoc |= 1 << i;
          }
        }
        if (chanmap & 2) {
          chanLoc |= 1 << 8;
        }
      }
      numDepSub++;
      offset += 2 * (dependentFrmsiz + 1);
    }
    const substream = {
      fscod,
      fscod2,
      bsid,
      bsmod,
      acmod,
      lfeon,
      numDepSub,
      chanLoc
    };
    return {
      dataRate,
      substreams: [substream]
    };
  };
  var splitEac3AudioFrames = (data) => {
    const frames = [];
    let offset = 0;
    while (offset < data.length) {
      if (offset + 6 > data.length || data[offset] !== 11 || data[offset + 1] !== 119) {
        return null;
      }
      const strmtyp = data[offset + 2] >> 6;
      const frmsiz = (data[offset + 2] & 7) << 8 | data[offset + 3];
      const fscod = data[offset + 4] >> 6;
      const numblkscod = fscod === 3 ? 3 : data[offset + 4] >> 4 & 3;
      const bsid = data[offset + 5] >> 3;
      const size = 2 * (frmsiz + 1);
      if (bsid <= 10 || offset + size > data.length) {
        return null;
      }
      if (strmtyp === 1) {
        const lastFrame = last(frames);
        if (!lastFrame) {
          return null;
        }
        lastFrame.size += size;
      } else {
        frames.push({
          offset,
          size,
          blockCount: EAC3_NUMBLKS_TABLE[numblkscod]
        });
      }
      offset += size;
    }
    return frames;
  };
  var parseEac3Config = (data) => {
    if (data.length < 2) {
      return null;
    }
    const bitstream = new Bitstream(data);
    const dataRate = bitstream.readBits(13);
    const numIndSub = bitstream.readBits(3);
    const substreams = [];
    for (let i = 0; i <= numIndSub; i++) {
      if (Math.ceil(bitstream.pos / 8) + 3 > data.length) {
        break;
      }
      const fscod = bitstream.readBits(2);
      const bsid = bitstream.readBits(5);
      bitstream.skipBits(1);
      bitstream.skipBits(1);
      const bsmod = bitstream.readBits(3);
      const acmod = bitstream.readBits(3);
      const lfeon = bitstream.readBits(1);
      bitstream.skipBits(3);
      const numDepSub = bitstream.readBits(4);
      let chanLoc = 0;
      if (numDepSub > 0) {
        chanLoc = bitstream.readBits(9);
      } else {
        bitstream.skipBits(1);
      }
      substreams.push({
        fscod,
        fscod2: null,
        bsid,
        bsmod,
        acmod,
        lfeon,
        numDepSub,
        chanLoc
      });
    }
    if (substreams.length === 0) {
      return null;
    }
    return { dataRate, substreams };
  };
  var getEac3SampleRate = (config) => {
    const sub = config.substreams[0];
    assert(sub);
    if (sub.fscod < 3) {
      return AC3_SAMPLE_RATES[sub.fscod];
    } else if (sub.fscod2 !== null && sub.fscod2 < 3) {
      return EAC3_REDUCED_SAMPLE_RATES[sub.fscod2];
    }
    return null;
  };
  var getEac3ChannelCount = (config) => {
    const sub = config.substreams[0];
    assert(sub);
    let channels = AC3_ACMOD_CHANNEL_COUNTS[sub.acmod] + sub.lfeon;
    if (sub.numDepSub > 0) {
      const CHAN_LOC_COUNTS = [2, 2, 1, 1, 2, 2, 2, 1, 1];
      for (let bit = 0; bit < 9; bit++) {
        if (sub.chanLoc & 1 << bit) {
          channels += CHAN_LOC_COUNTS[bit];
        }
      }
    }
    return channels;
  };
  var DTS_EXSS_SYNC_WORD = 1683496997;
  var DTS_CORE_FRAME_HEADER_SIZE = 18;
  var DTS_EXSS_HEADER_PREFIX_SIZE = 10;
  var DTS_PCM_BLOCK_SAMPLES = 32;
  var DTS_SPECIFIC_BOX_SIZE = 20;
  var DTS_SUBBAND_SAMPLES = 8;
  var DTS_CORE_SAMPLE_RATES = [
    0,
    8e3,
    16e3,
    32e3,
    0,
    0,
    11025,
    22050,
    44100,
    0,
    0,
    12e3,
    24e3,
    48e3,
    96e3,
    192e3
  ];
  var DTS_CORE_BIT_RATES = [
    32e3,
    56e3,
    64e3,
    96e3,
    112e3,
    128e3,
    192e3,
    224e3,
    256e3,
    32e4,
    384e3,
    448e3,
    512e3,
    576e3,
    64e4,
    768e3,
    96e4,
    1024e3,
    1152e3,
    128e4,
    1344e3,
    1408e3,
    1411200,
    1472e3,
    1536e3,
    192e4,
    2048e3,
    3072e3,
    384e4,
    0,
    0,
    0
  ];
  var DTS_PCM_RESOLUTIONS = [16, 16, 20, 20, 0, 24, 24, 0];
  var DTS_AMODE_CHANNEL_COUNTS = [1, 2, 2, 2, 2, 3, 3, 4, 4, 5, 6, 6, 6, 7, 8, 8];
  var DTS_AMODE_CHANNEL_LAYOUTS = [
    1,
    2,
    2,
    2,
    2,
    3,
    18,
    19,
    6,
    7,
    518,
    323,
    83,
    519,
    582,
    535
  ];
  var DTS_CHANNEL_LAYOUT_LFE1 = 8;
  var DTS_CHANNEL_LAYOUT_PAIR_MASK = 44646;
  var DTS_EXSS_REF_CLOCKS = [32e3, 44100, 48e3, 0];
  var DTS_EXSS_SAMPLE_RATES = [
    8e3,
    16e3,
    32e3,
    64e3,
    128e3,
    22050,
    44100,
    88200,
    176400,
    352800,
    12e3,
    24e3,
    48e3,
    96e3,
    192e3,
    384e3
  ];
  var DTS_SPECIFIC_BOX_FRAME_DURATIONS = [512, 1024, 2048, 4096];
  var parseDtsFrame = (data) => {
    const core = parseDtsCoreFrameHeader(data);
    const view2 = toDataView(data);
    let offset = core ? Math.ceil(core.frameSize / 4) * 4 : 0;
    let firstExss = null;
    while (offset + 4 <= data.length && view2.getUint32(offset) === DTS_EXSS_SYNC_WORD) {
      const exss = parseDtsExssHeader(data.subarray(offset));
      if (!exss) {
        break;
      }
      firstExss ??= exss;
      offset += exss.frameSize;
    }
    if (core) {
      return {
        frameSize: firstExss ? offset : core.frameSize,
        sampleRate: core.sampleRate,
        numberOfChannels: core.numberOfChannels,
        sampleCount: core.sampleCount,
        channelLayout: core.channelLayout,
        pcmResolution: core.pcmResolution,
        bitRate: core.bitRate,
        core,
        hasExtensions: firstExss !== null
      };
    }
    if (!firstExss?.asset) {
      return null;
    }
    const { asset } = firstExss;
    return {
      frameSize: offset,
      sampleRate: asset.sampleRate,
      numberOfChannels: asset.numberOfChannels,
      sampleCount: asset.sampleCount,
      channelLayout: asset.channelLayout,
      pcmResolution: asset.pcmResolution,
      bitRate: 0,
      core: null,
      hasExtensions: true
    };
  };
  var extractDtsFourCcFromPacket = (data) => {
    const frameInfo = parseDtsFrame(data);
    if (!frameInfo?.core) {
      return null;
    }
    return frameInfo.hasExtensions ? "dtsh" : "dtsc";
  };
  var parseDtsCoreFrameHeader = (data) => {
    if (data.length < DTS_CORE_FRAME_HEADER_SIZE) {
      return null;
    }
    if (data[0] !== 127 || data[1] !== 254 || data[2] !== 128 || data[3] !== 1) {
      return null;
    }
    const bitstream = new Bitstream(data);
    bitstream.skipBits(32);
    bitstream.skipBits(1);
    if (bitstream.readBits(5) !== DTS_PCM_BLOCK_SAMPLES - 1) {
      return null;
    }
    const cpf = bitstream.readBits(1);
    const npcmblocks = bitstream.readBits(7) + 1;
    if (npcmblocks % DTS_SUBBAND_SAMPLES !== 0) {
      return null;
    }
    const frameSize = bitstream.readBits(14) + 1;
    if (frameSize < 96) {
      return null;
    }
    const amode = bitstream.readBits(6);
    if (amode >= DTS_AMODE_CHANNEL_COUNTS.length) {
      return null;
    }
    const sampleRate = DTS_CORE_SAMPLE_RATES[bitstream.readBits(4)];
    if (sampleRate === 0) {
      return null;
    }
    const bitRate = DTS_CORE_BIT_RATES[bitstream.readBits(5)];
    if (bitstream.readBits(1) !== 0) {
      return null;
    }
    bitstream.skipBits(1 + 1 + 1 + 1);
    const extAudioId = bitstream.readBits(3);
    const extAudio = bitstream.readBits(1);
    bitstream.skipBits(1);
    const lff = bitstream.readBits(2);
    if (lff === 3) {
      return null;
    }
    bitstream.skipBits(1);
    if (cpf) {
      bitstream.skipBits(16);
    }
    bitstream.skipBits(1 + 4 + 2);
    const pcmResolution = DTS_PCM_RESOLUTIONS[bitstream.readBits(3)];
    if (pcmResolution === 0) {
      return null;
    }
    const lfePresent = lff !== 0;
    return {
      frameSize,
      sampleRate,
      numberOfChannels: DTS_AMODE_CHANNEL_COUNTS[amode] + (lfePresent ? 1 : 0),
      sampleCount: npcmblocks * DTS_PCM_BLOCK_SAMPLES,
      channelLayout: DTS_AMODE_CHANNEL_LAYOUTS[amode] | (lfePresent ? DTS_CHANNEL_LAYOUT_LFE1 : 0),
      amode,
      lfePresent,
      bitRate,
      pcmResolution,
      extAudioId: extAudio ? extAudioId : null
    };
  };
  var parseDtsExssHeader = (data) => {
    if (data.length < DTS_EXSS_HEADER_PREFIX_SIZE) {
      return null;
    }
    if (data[0] !== 100 || data[1] !== 88 || data[2] !== 32 || data[3] !== 37) {
      return null;
    }
    const bitstream = new Bitstream(data);
    bitstream.skipBits(32);
    bitstream.skipBits(8);
    const extSsIndex = bitstream.readBits(2);
    const wideHeader = bitstream.readBits(1);
    const headerSizeBits = 8 + 4 * wideHeader;
    const frameSizeBits = 16 + 4 * wideHeader;
    bitstream.skipBits(headerSizeBits);
    const frameSize = bitstream.readBits(frameSizeBits) + 1;
    const incomplete = { frameSize, asset: null };
    if (!bitstream.readBits(1)) {
      return incomplete;
    }
    const refClock = DTS_EXSS_REF_CLOCKS[bitstream.readBits(2)];
    const frameDurationCycles = 512 * (bitstream.readBits(3) + 1);
    if (bitstream.readBits(1)) {
      bitstream.skipBits(32 + 4);
    }
    const numAudioPresentations = bitstream.readBits(3) + 1;
    const numAssets = bitstream.readBits(3) + 1;
    const activeExssMasks = [];
    for (let i = 0; i < numAudioPresentations; i++) {
      activeExssMasks.push(bitstream.readBits(extSsIndex + 1));
    }
    for (const mask of activeExssMasks) {
      bitstream.skipBits(8 * popcount(mask));
    }
    if (bitstream.readBits(1)) {
      bitstream.skipBits(2);
      const spkrMaskBits = bitstream.readBits(2) + 1 << 2;
      const numMixOutConfigs = bitstream.readBits(2) + 1;
      bitstream.skipBits(numMixOutConfigs * spkrMaskBits);
    }
    for (let i = 0; i < numAssets; i++) {
      bitstream.skipBits(frameSizeBits);
    }
    bitstream.skipBits(9);
    bitstream.skipBits(3);
    if (bitstream.readBits(1)) {
      bitstream.skipBits(4);
    }
    if (bitstream.readBits(1)) {
      bitstream.skipBits(24);
    }
    if (bitstream.readBits(1)) {
      bitstream.skipBits(8 * (bitstream.readBits(10) + 1));
    }
    const pcmResolution = bitstream.readBits(5) + 1;
    const sampleRate = DTS_EXSS_SAMPLE_RATES[bitstream.readBits(4)];
    const numberOfChannels = bitstream.readBits(8) + 1;
    let channelLayout = 0;
    if (bitstream.readBits(1)) {
      if (numberOfChannels > 2) {
        bitstream.skipBits(1);
      }
      if (numberOfChannels > 6) {
        bitstream.skipBits(1);
      }
      if (bitstream.readBits(1)) {
        const spkrMaskBits = bitstream.readBits(2) + 1 << 2;
        channelLayout = bitstream.readBits(spkrMaskBits);
      }
    }
    if (refClock === 0 || bitstream.getBitsLeft() < 0) {
      return incomplete;
    }
    return {
      frameSize,
      asset: {
        sampleRate,
        numberOfChannels,
        sampleCount: Math.round(frameDurationCycles * sampleRate / refClock),
        channelLayout,
        pcmResolution
      }
    };
  };
  var parseDtsSpecificBox = (data) => {
    if (data.length < DTS_SPECIFIC_BOX_SIZE) {
      return null;
    }
    const view2 = toDataView(data);
    const sampleRate = view2.getUint32(0);
    if (sampleRate === 0) {
      return null;
    }
    const bitstream = new Bitstream(data);
    bitstream.seekToByte(13);
    const frameDuration = bitstream.readBits(2);
    bitstream.skipBits(5);
    const coreLfePresent = bitstream.readBits(1);
    const coreLayout = bitstream.readBits(6);
    bitstream.skipBits(14);
    bitstream.skipBits(1);
    bitstream.skipBits(3);
    const channelLayout = bitstream.readBits(16);
    let numberOfChannels = null;
    if (channelLayout !== 0) {
      numberOfChannels = getDtsChannelCount(channelLayout);
    } else if (coreLayout < DTS_AMODE_CHANNEL_COUNTS.length) {
      numberOfChannels = DTS_AMODE_CHANNEL_COUNTS[coreLayout] + coreLfePresent;
    }
    return {
      sampleRate,
      maxBitrate: view2.getUint32(4),
      avgBitrate: view2.getUint32(8),
      pcmSampleDepth: data[12],
      sampleCount: DTS_SPECIFIC_BOX_FRAME_DURATIONS[frameDuration],
      channelLayout,
      numberOfChannels
    };
  };
  var DTS_CORE_EXTENSION_STREAM_CONSTRUCTIONS = {
    0: 2,
    2: 4,
    6: 3
  };
  var buildDtsSpecificBox = (frameInfo) => {
    const bytes2 = new Uint8Array(DTS_SPECIFIC_BOX_SIZE);
    const view2 = toDataView(bytes2);
    view2.setUint32(0, frameInfo.sampleRate);
    view2.setUint32(4, frameInfo.bitRate);
    view2.setUint32(8, frameInfo.bitRate);
    bytes2[12] = frameInfo.pcmResolution;
    let streamConstruction = 0;
    if (frameInfo.core && !frameInfo.hasExtensions) {
      const { extAudioId } = frameInfo.core;
      streamConstruction = extAudioId === null ? 1 : DTS_CORE_EXTENSION_STREAM_CONSTRUCTIONS[extAudioId] ?? 0;
    }
    const bitstream = new Bitstream(bytes2);
    bitstream.seekToByte(13);
    bitstream.writeBits(2, Math.max(DTS_SPECIFIC_BOX_FRAME_DURATIONS.indexOf(frameInfo.sampleCount), 0));
    bitstream.writeBits(5, streamConstruction);
    bitstream.writeBits(1, frameInfo.core?.lfePresent ? 1 : 0);
    bitstream.writeBits(6, frameInfo.core?.amode ?? 0);
    bitstream.writeBits(14, frameInfo.core ? frameInfo.core.frameSize - 1 : 0);
    bitstream.writeBits(1, 0);
    bitstream.writeBits(3, 0);
    bitstream.writeBits(16, frameInfo.channelLayout);
    bitstream.writeBits(1, 0);
    bitstream.writeBits(1, 0);
    bitstream.writeBits(1, 0);
    bitstream.writeBits(5, 0);
    return bytes2;
  };
  var getDtsChannelCount = (channelLayout) => {
    return popcount(channelLayout) + popcount(channelLayout & DTS_CHANNEL_LAYOUT_PAIR_MASK);
  };

  // ../../../node_modules/mediabunny/dist/modules/src/subtitles.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var inlineTimestampRegex = /<(?:(\d{2,}):)?(\d{2}):(\d{2}).(\d{3})>/g;
  var formatSubtitleTimestamp = (timeInSeconds) => {
    const totalMilliseconds = Math.round(1e3 * timeInSeconds);
    const hours = Math.floor(totalMilliseconds / (60 * 60 * 1e3));
    const minutes = Math.floor(totalMilliseconds % (60 * 60 * 1e3) / (60 * 1e3));
    const seconds = Math.floor(totalMilliseconds % (60 * 1e3) / 1e3);
    const milliseconds = totalMilliseconds % 1e3;
    return hours.toString().padStart(2, "0") + ":" + minutes.toString().padStart(2, "0") + ":" + seconds.toString().padStart(2, "0") + "." + milliseconds.toString().padStart(3, "0");
  };

  // ../../../node_modules/mediabunny/dist/modules/src/media-source.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var MediaSource = class {
    constructor() {
      this._connectedTrack = null;
      this._closingPromise = null;
      this._nominalBitrate = null;
    }
    /** @internal */
    _ensureValidAdd() {
      if (!this._connectedTrack) {
        throw new Error("Source is not connected to an output track.");
      }
      if (this._connectedTrack.output.state === "canceled") {
        throw new Error("Output has been canceled.");
      }
      if (this._connectedTrack.output.state === "finalizing" || this._connectedTrack.output.state === "finalized") {
        throw new Error("Output has been finalized.");
      }
      if (this._connectedTrack.output.state === "pending") {
        throw new Error("Output has not started.");
      }
      if (this._closingPromise) {
        throw new Error("Source is closed.");
      }
    }
    /** @internal */
    async _start() {
    }
    /** @internal */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async _flushAndClose(forceClose) {
    }
    /**
     * Closes this source. This prevents future samples from being added and signals to the output file that no further
     * samples will come in for this track. Calling `.close()` is optional but recommended after adding the
     * last sample - for improved performance and reduced memory usage.
     */
    close() {
      if (this._closingPromise) {
        return;
      }
      const connectedTrack = this._connectedTrack;
      if (!connectedTrack) {
        throw new Error("Cannot call close without connecting the source to an output track.");
      }
      if (connectedTrack.output.state === "pending") {
        throw new Error("Cannot call close before output has been started.");
      }
      this._closingPromise = (async () => {
        await this._flushAndClose(false);
        if (connectedTrack.output.state === "finalizing" || connectedTrack.output.state === "finalized") {
          return;
        }
        await connectedTrack.output._muxer.onTrackClose(connectedTrack);
      })();
      this._closingPromise.catch(() => {
      });
    }
    /** @internal */
    async _flushOrWaitForOngoingClose(forceClose) {
      return this._closingPromise ??= this._flushAndClose(forceClose);
    }
  };
  var VideoSource = class extends MediaSource {
    /** Internal constructor. */
    constructor(codec) {
      super();
      if (!VIDEO_CODECS.includes(codec)) {
        throw new TypeError(`Invalid video codec '${codec}'. Must be one of: ${VIDEO_CODECS.join(", ")}.`);
      }
      this._codec = codec;
    }
  };
  var maybeEnsureIsKeyPacket = (track, packet) => {
    if (track.metadata.hasOnlyKeyPackets && packet.type !== "key") {
      throw new Error("Cannot add non-key packets to a hasOnlyKeyPackets video track.");
    }
  };
  var EncodedVideoPacketSource = class extends VideoSource {
    /** Creates a new {@link EncodedVideoPacketSource} whose packets are encoded using `codec`. */
    constructor(codec) {
      super(codec);
    }
    /**
     * Adds an encoded packet to the output video track. Packets must be added in *decode order*, while a packet's
     * timestamp must be its *presentation timestamp*. B-frames are handled automatically.
     *
     * @param meta - Additional metadata from the encoder. You should pass this for the first call, including a valid
     * decoder config.
     *
     * @returns A Promise that resolves once the output is ready to receive more samples. You should await this Promise
     * to respect writer and encoder backpressure.
     */
    add(packet, meta) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      if (packet.isMetadataOnly) {
        throw new TypeError("Metadata-only packets cannot be added.");
      }
      if (meta !== void 0 && (!meta || typeof meta !== "object")) {
        throw new TypeError("meta, when provided, must be an object.");
      }
      this._ensureValidAdd();
      maybeEnsureIsKeyPacket(this._connectedTrack, packet);
      return this._connectedTrack.output._muxer.addEncodedVideoPacket(this._connectedTrack, packet, meta);
    }
  };
  var AudioSource = class extends MediaSource {
    /** Internal constructor. */
    constructor(codec) {
      super();
      if (!AUDIO_CODECS.includes(codec)) {
        throw new TypeError(`Invalid audio codec '${codec}'. Must be one of: ${AUDIO_CODECS.join(", ")}.`);
      }
      this._codec = codec;
    }
  };
  var EncodedAudioPacketSource = class extends AudioSource {
    /** Creates a new {@link EncodedAudioPacketSource} whose packets are encoded using `codec`. */
    constructor(codec) {
      super(codec);
    }
    /**
     * Adds an encoded packet to the output audio track. Packets must be added in *decode order*.
     *
     * @param meta - Additional metadata from the encoder. You should pass this for the first call, including a valid
     * decoder config.
     *
     * @returns A Promise that resolves once the output is ready to receive more samples. You should await this Promise
     * to respect writer and encoder backpressure.
     */
    add(packet, meta) {
      if (!(packet instanceof EncodedPacket)) {
        throw new TypeError("packet must be an EncodedPacket.");
      }
      if (packet.isMetadataOnly) {
        throw new TypeError("Metadata-only packets cannot be added.");
      }
      if (meta !== void 0 && (!meta || typeof meta !== "object")) {
        throw new TypeError("meta, when provided, must be an object.");
      }
      this._ensureValidAdd();
      return this._connectedTrack.output._muxer.addEncodedAudioPacket(this._connectedTrack, packet, meta);
    }
  };
  var SubtitleSource = class extends MediaSource {
    /** Internal constructor. */
    constructor(codec) {
      super();
      if (!SUBTITLE_CODECS.includes(codec)) {
        throw new TypeError(`Invalid subtitle codec '${codec}'. Must be one of: ${SUBTITLE_CODECS.join(", ")}.`);
      }
      this._codec = codec;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/codec.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var VIDEO_CODECS = [
    "avc",
    "hevc",
    "vp9",
    "av1",
    "vp8",
    "prores"
  ];
  var PCM_AUDIO_CODECS = [
    "pcm-s16",
    // We don't prefix 'le' so we're compatible with the WebCodecs-registered PCM codec strings
    "pcm-s16be",
    "pcm-s24",
    "pcm-s24be",
    "pcm-s32",
    "pcm-s32be",
    "pcm-f32",
    "pcm-f32be",
    "pcm-f64",
    "pcm-f64be",
    "pcm-u8",
    "pcm-s8",
    "ulaw",
    "alaw"
  ];
  var NON_PCM_AUDIO_CODECS = [
    "aac",
    "opus",
    "mp3",
    "vorbis",
    "flac",
    "ac3",
    "eac3",
    "dts",
    "truehd"
  ];
  var AUDIO_CODECS = [
    ...NON_PCM_AUDIO_CODECS,
    ...PCM_AUDIO_CODECS
  ];
  var SUBTITLE_CODECS = [
    "webvtt"
  ];
  var AUDIO_CODECS_WITH_DELTA_PACKETS = ["truehd"];
  var AVC_LEVEL_TABLE = [
    { maxMacroblocks: 99, maxBitrate: 64e3, maxDpbMbs: 396, level: 10 },
    // Level 1
    { maxMacroblocks: 396, maxBitrate: 192e3, maxDpbMbs: 900, level: 11 },
    // Level 1.1
    { maxMacroblocks: 396, maxBitrate: 384e3, maxDpbMbs: 2376, level: 12 },
    // Level 1.2
    { maxMacroblocks: 396, maxBitrate: 768e3, maxDpbMbs: 2376, level: 13 },
    // Level 1.3
    { maxMacroblocks: 396, maxBitrate: 2e6, maxDpbMbs: 2376, level: 20 },
    // Level 2
    { maxMacroblocks: 792, maxBitrate: 4e6, maxDpbMbs: 4752, level: 21 },
    // Level 2.1
    { maxMacroblocks: 1620, maxBitrate: 4e6, maxDpbMbs: 8100, level: 22 },
    // Level 2.2
    { maxMacroblocks: 1620, maxBitrate: 1e7, maxDpbMbs: 8100, level: 30 },
    // Level 3
    { maxMacroblocks: 3600, maxBitrate: 14e6, maxDpbMbs: 18e3, level: 31 },
    // Level 3.1
    { maxMacroblocks: 5120, maxBitrate: 2e7, maxDpbMbs: 20480, level: 32 },
    // Level 3.2
    { maxMacroblocks: 8192, maxBitrate: 2e7, maxDpbMbs: 32768, level: 40 },
    // Level 4
    { maxMacroblocks: 8192, maxBitrate: 5e7, maxDpbMbs: 32768, level: 41 },
    // Level 4.1
    { maxMacroblocks: 8704, maxBitrate: 5e7, maxDpbMbs: 34816, level: 42 },
    // Level 4.2
    { maxMacroblocks: 22080, maxBitrate: 135e6, maxDpbMbs: 110400, level: 50 },
    // Level 5
    { maxMacroblocks: 36864, maxBitrate: 24e7, maxDpbMbs: 184320, level: 51 },
    // Level 5.1
    { maxMacroblocks: 36864, maxBitrate: 24e7, maxDpbMbs: 184320, level: 52 },
    // Level 5.2
    { maxMacroblocks: 139264, maxBitrate: 24e7, maxDpbMbs: 696320, level: 60 },
    // Level 6
    { maxMacroblocks: 139264, maxBitrate: 48e7, maxDpbMbs: 696320, level: 61 },
    // Level 6.1
    { maxMacroblocks: 139264, maxBitrate: 8e8, maxDpbMbs: 696320, level: 62 }
    // Level 6.2
  ];
  var VP9_LEVEL_TABLE = [
    { maxPictureSize: 36864, maxBitrate: 2e5, level: 10 },
    // Level 1
    { maxPictureSize: 73728, maxBitrate: 8e5, level: 11 },
    // Level 1.1
    { maxPictureSize: 122880, maxBitrate: 18e5, level: 20 },
    // Level 2
    { maxPictureSize: 245760, maxBitrate: 36e5, level: 21 },
    // Level 2.1
    { maxPictureSize: 552960, maxBitrate: 72e5, level: 30 },
    // Level 3
    { maxPictureSize: 983040, maxBitrate: 12e6, level: 31 },
    // Level 3.1
    { maxPictureSize: 2228224, maxBitrate: 18e6, level: 40 },
    // Level 4
    { maxPictureSize: 2228224, maxBitrate: 3e7, level: 41 },
    // Level 4.1
    { maxPictureSize: 8912896, maxBitrate: 6e7, level: 50 },
    // Level 5
    { maxPictureSize: 8912896, maxBitrate: 12e7, level: 51 },
    // Level 5.1
    { maxPictureSize: 8912896, maxBitrate: 18e7, level: 52 },
    // Level 5.2
    { maxPictureSize: 35651584, maxBitrate: 18e7, level: 60 },
    // Level 6
    { maxPictureSize: 35651584, maxBitrate: 24e7, level: 61 },
    // Level 6.1
    { maxPictureSize: 35651584, maxBitrate: 48e7, level: 62 }
    // Level 6.2
  ];
  var AV1_LEVEL_TABLE = [
    // Level 2.0 (Main Tier)
    { maxPictureSize: 147456, maxHSize: 2048, maxVSize: 1152, maxBitrate: 15e5, tier: "M", level: 0 },
    // Level 2.1 (Main Tier)
    { maxPictureSize: 278784, maxHSize: 2816, maxVSize: 1584, maxBitrate: 3e6, tier: "M", level: 1 },
    // Level 3.0 (Main Tier)
    { maxPictureSize: 665856, maxHSize: 4352, maxVSize: 2448, maxBitrate: 6e6, tier: "M", level: 4 },
    // Level 3.1 (Main Tier)
    { maxPictureSize: 1065024, maxHSize: 5504, maxVSize: 3096, maxBitrate: 1e7, tier: "M", level: 5 },
    // Level 4.0 (Main Tier)
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 12e6, tier: "M", level: 8 },
    // Level 4.0 (High Tier)
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 3e7, tier: "H", level: 8 },
    // Level 4.1 (Main Tier)
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 2e7, tier: "M", level: 9 },
    // Level 4.1 (High Tier)
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 5e7, tier: "H", level: 9 },
    // Level 5.0 (Main Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 3e7, tier: "M", level: 12 },
    // Level 5.0 (High Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 1e8, tier: "H", level: 12 },
    // Level 5.1 (Main Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 4e7, tier: "M", level: 13 },
    // Level 5.1 (High Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 16e7, tier: "H", level: 13 },
    // Level 5.2 (Main Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 6e7, tier: "M", level: 14 },
    // Level 5.2 (High Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 24e7, tier: "H", level: 14 },
    // Level 5.3 (Main Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 6e7, tier: "M", level: 15 },
    // Level 5.3 (High Tier)
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 24e7, tier: "H", level: 15 },
    // Level 6.0 (Main Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 6e7, tier: "M", level: 16 },
    // Level 6.0 (High Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 24e7, tier: "H", level: 16 },
    // Level 6.1 (Main Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 1e8, tier: "M", level: 17 },
    // Level 6.1 (High Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 48e7, tier: "H", level: 17 },
    // Level 6.2 (Main Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 16e7, tier: "M", level: 18 },
    // Level 6.2 (High Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 8e8, tier: "H", level: 18 },
    // Level 6.3 (Main Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 16e7, tier: "M", level: 19 },
    // Level 6.3 (High Tier)
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 8e8, tier: "H", level: 19 }
  ];
  var VP9_DEFAULT_SUFFIX = ".01.01.01.01.00";
  var AV1_DEFAULT_SUFFIX = ".0.110.01.01.01.0";
  var PRORES_FOURCCS = [
    "ap4x",
    // ProRes 4444 XQ
    "ap4h",
    // ProRes 4444
    "apch",
    // ProRes 422 High Quality
    "apcn",
    // ProRes 422 Standard Definition
    "apcs",
    // ProRes 422 LT
    "apco"
    // ProRes 422 Proxy
  ];
  var DTS_FOURCCS = [
    "dtsc",
    // DTS core
    "dtsh",
    // DTS-HD, core plus extension substreams
    "dtsl",
    // DTS-HD Lossless, no core
    "dtse"
    // DTS Express
  ];
  var generateAv1CodecConfigurationFromCodecString = (codecString) => {
    const parts = codecString.split(".");
    const marker = 1;
    const version = 1;
    const firstByte = (marker << 7) + version;
    const profile = Number(parts[1]);
    const levelAndTier = parts[2];
    const level = Number(levelAndTier.slice(0, -1));
    const secondByte = (profile << 5) + level;
    const tier = levelAndTier.slice(-1) === "H" ? 1 : 0;
    const bitDepth = Number(parts[3]);
    const highBitDepth = bitDepth === 8 ? 0 : 1;
    const twelveBit = bitDepth === 12 ? 1 : 0;
    const monochrome = parts[4] ? Number(parts[4]) : 0;
    const chromaSubsamplingX = parts[5] ? Number(parts[5][0]) : 1;
    const chromaSubsamplingY = parts[5] ? Number(parts[5][1]) : 1;
    const chromaSamplePosition = parts[5] ? Number(parts[5][2]) : 0;
    const thirdByte = (tier << 7) + (highBitDepth << 6) + (twelveBit << 5) + (monochrome << 4) + (chromaSubsamplingX << 3) + (chromaSubsamplingY << 2) + chromaSamplePosition;
    const initialPresentationDelayPresent = 0;
    const fourthByte = initialPresentationDelayPresent;
    return [firstByte, secondByte, thirdByte, fourthByte];
  };
  var extractVideoCodecString = (trackInfo) => {
    const { codec, codecDescription, colorSpace, avcCodecInfo, hevcCodecInfo, vp9CodecInfo, av1CodecInfo, proresFormat } = trackInfo;
    if (codec === "avc") {
      assert(trackInfo.avcType !== null);
      if (avcCodecInfo) {
        const bytes2 = new Uint8Array([
          avcCodecInfo.avcProfileIndication,
          avcCodecInfo.profileCompatibility,
          avcCodecInfo.avcLevelIndication
        ]);
        return `avc${trackInfo.avcType}.${bytesToHexString(bytes2)}`;
      }
      if (!codecDescription || codecDescription.byteLength < 4) {
        throw new TypeError("AVC decoder description is not provided or is not at least 4 bytes long.");
      }
      return `avc${trackInfo.avcType}.${bytesToHexString(codecDescription.subarray(1, 4))}`;
    } else if (codec === "hevc") {
      assert(trackInfo.hevcType !== null);
      let generalProfileSpace;
      let generalProfileIdc;
      let compatibilityFlags;
      let generalTierFlag;
      let generalLevelIdc;
      let constraintFlags;
      if (hevcCodecInfo) {
        generalProfileSpace = hevcCodecInfo.generalProfileSpace;
        generalProfileIdc = hevcCodecInfo.generalProfileIdc;
        compatibilityFlags = reverseBitsU32(hevcCodecInfo.generalProfileCompatibilityFlags);
        generalTierFlag = hevcCodecInfo.generalTierFlag;
        generalLevelIdc = hevcCodecInfo.generalLevelIdc;
        constraintFlags = [...hevcCodecInfo.generalConstraintIndicatorFlags];
      } else {
        if (!codecDescription || codecDescription.byteLength < 23) {
          throw new TypeError("HEVC decoder description is not provided or is not at least 23 bytes long.");
        }
        const view2 = toDataView(codecDescription);
        const profileByte = view2.getUint8(1);
        generalProfileSpace = profileByte >> 6 & 3;
        generalProfileIdc = profileByte & 31;
        compatibilityFlags = reverseBitsU32(view2.getUint32(2));
        generalTierFlag = profileByte >> 5 & 1;
        generalLevelIdc = view2.getUint8(12);
        constraintFlags = [];
        for (let i = 0; i < 6; i++) {
          constraintFlags.push(view2.getUint8(6 + i));
        }
      }
      let codecString = `${trackInfo.hevcType}.`;
      codecString += ["", "A", "B", "C"][generalProfileSpace] + generalProfileIdc;
      codecString += ".";
      codecString += compatibilityFlags.toString(16).toUpperCase();
      codecString += ".";
      codecString += generalTierFlag === 0 ? "L" : "H";
      codecString += generalLevelIdc;
      while (constraintFlags.length > 0 && constraintFlags[constraintFlags.length - 1] === 0) {
        constraintFlags.pop();
      }
      if (constraintFlags.length > 0) {
        codecString += ".";
        codecString += constraintFlags.map((x) => x.toString(16).toUpperCase()).join(".");
      }
      return codecString;
    } else if (codec === "vp8") {
      return "vp8";
    } else if (codec === "vp9") {
      const pictureSize = trackInfo.width * trackInfo.height;
      let levelFromSize = last(VP9_LEVEL_TABLE).level;
      for (const entry of VP9_LEVEL_TABLE) {
        if (pictureSize <= entry.maxPictureSize) {
          levelFromSize = entry.level;
          break;
        }
      }
      if (!vp9CodecInfo) {
        return `vp09.00.${levelFromSize.toString().padStart(2, "0")}.08`;
      }
      const profile = vp9CodecInfo.profile.toString().padStart(2, "0");
      const level = (vp9CodecInfo.level === 0 ? levelFromSize : vp9CodecInfo.level).toString().padStart(2, "0");
      const bitDepth = vp9CodecInfo.bitDepth.toString().padStart(2, "0");
      const chromaSubsampling = vp9CodecInfo.chromaSubsampling.toString().padStart(2, "0");
      const colourPrimaries = vp9CodecInfo.colourPrimaries.toString().padStart(2, "0");
      const transferCharacteristics = vp9CodecInfo.transferCharacteristics.toString().padStart(2, "0");
      const matrixCoefficients = vp9CodecInfo.matrixCoefficients.toString().padStart(2, "0");
      const videoFullRangeFlag = vp9CodecInfo.videoFullRangeFlag.toString().padStart(2, "0");
      let string = `vp09.${profile}.${level}.${bitDepth}.${chromaSubsampling}`;
      string += `.${colourPrimaries}.${transferCharacteristics}.${matrixCoefficients}.${videoFullRangeFlag}`;
      if (string.endsWith(VP9_DEFAULT_SUFFIX)) {
        string = string.slice(0, -VP9_DEFAULT_SUFFIX.length);
      }
      return string;
    } else if (codec === "av1") {
      if (!av1CodecInfo) {
        const pictureSize = trackInfo.width * trackInfo.height;
        let level2 = last(AV1_LEVEL_TABLE).level;
        for (const entry of AV1_LEVEL_TABLE) {
          if (pictureSize <= entry.maxPictureSize && trackInfo.width <= entry.maxHSize && trackInfo.height <= entry.maxVSize) {
            level2 = entry.level;
            break;
          }
        }
        return `av01.0.${level2.toString().padStart(2, "0")}M.08`;
      }
      const profile = av1CodecInfo.profile;
      const level = av1CodecInfo.level.toString().padStart(2, "0");
      const tier = av1CodecInfo.tier ? "H" : "M";
      const bitDepth = av1CodecInfo.bitDepth.toString().padStart(2, "0");
      const monochrome = av1CodecInfo.monochrome ? "1" : "0";
      const chromaSubsampling = 100 * av1CodecInfo.chromaSubsamplingX + 10 * av1CodecInfo.chromaSubsamplingY + 1 * (av1CodecInfo.chromaSubsamplingX && av1CodecInfo.chromaSubsamplingY ? av1CodecInfo.chromaSamplePosition : 0);
      let colorPrimaries;
      let transferCharacteristics;
      let matrixCoefficients;
      let videoFullRangeFlag;
      if (av1CodecInfoHasColorInfo(av1CodecInfo)) {
        colorPrimaries = av1CodecInfo.colourPrimaries;
        transferCharacteristics = av1CodecInfo.transferCharacteristics;
        matrixCoefficients = av1CodecInfo.matrixCoefficients;
        videoFullRangeFlag = av1CodecInfo.videoFullRangeFlag;
      } else {
        colorPrimaries = colorSpace?.primaries ? COLOR_PRIMARIES_MAP[colorSpace.primaries] : 1;
        transferCharacteristics = colorSpace?.transfer ? TRANSFER_CHARACTERISTICS_MAP[colorSpace.transfer] : 1;
        matrixCoefficients = colorSpace?.matrix ? MATRIX_COEFFICIENTS_MAP[colorSpace.matrix] : 1;
        videoFullRangeFlag = colorSpace?.fullRange ? 1 : 0;
      }
      let string = `av01.${profile}.${level}${tier}.${bitDepth}`;
      string += `.${monochrome}.${chromaSubsampling.toString().padStart(3, "0")}`;
      string += `.${colorPrimaries.toString().padStart(2, "0")}`;
      string += `.${transferCharacteristics.toString().padStart(2, "0")}`;
      string += `.${matrixCoefficients.toString().padStart(2, "0")}`;
      string += `.${videoFullRangeFlag}`;
      if (string.endsWith(AV1_DEFAULT_SUFFIX)) {
        string = string.slice(0, -AV1_DEFAULT_SUFFIX.length);
      }
      return string;
    } else if (codec === "prores") {
      return proresFormat ?? "apch";
    } else if (codec !== null) {
      assertNever(codec);
    }
    throw new TypeError(`Unhandled codec '${codec}'.`);
  };
  var extractColorSpace = (info) => {
    switch (info.codec) {
      case "avc":
        {
          let spsData = info.avcCodecInfo?.sequenceParameterSets[0];
          if (!spsData && info.codecDescription) {
            spsData = deserializeAvcDecoderConfigurationRecord(info.codecDescription)?.sequenceParameterSets[0];
          }
          if (spsData) {
            const spsInfo = parseAvcSps(spsData);
            if (spsInfo) {
              return {
                primaries: COLOR_PRIMARIES_MAP_INVERSE[spsInfo.colourPrimaries],
                transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[spsInfo.transferCharacteristics],
                matrix: MATRIX_COEFFICIENTS_MAP_INVERSE[spsInfo.matrixCoefficients],
                fullRange: !!spsInfo.fullRangeFlag
              };
            }
          }
        }
        ;
        break;
      case "hevc":
        {
          let spsData = info.hevcCodecInfo?.arrays.find((x) => x.nalUnitType === HevcNalUnitType.SPS_NUT)?.nalUnits[0];
          if (!spsData && info.codecDescription) {
            spsData = deserializeHevcDecoderConfigurationRecord(info.codecDescription)?.arrays.find((x) => x.nalUnitType === HevcNalUnitType.SPS_NUT)?.nalUnits[0];
          }
          if (spsData) {
            const spsInfo = parseHevcSps(spsData);
            if (spsInfo) {
              return {
                primaries: COLOR_PRIMARIES_MAP_INVERSE[spsInfo.colourPrimaries],
                transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[spsInfo.transferCharacteristics],
                matrix: MATRIX_COEFFICIENTS_MAP_INVERSE[spsInfo.matrixCoefficients],
                fullRange: !!spsInfo.fullRangeFlag
              };
            }
          }
        }
        ;
        break;
      case "vp8":
        {
        }
        ;
        break;
      case "vp9":
        {
          if (info.vp9CodecInfo) {
            return {
              primaries: COLOR_PRIMARIES_MAP_INVERSE[info.vp9CodecInfo.colourPrimaries],
              transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[info.vp9CodecInfo.transferCharacteristics],
              matrix: MATRIX_COEFFICIENTS_MAP_INVERSE[info.vp9CodecInfo.matrixCoefficients],
              fullRange: !!info.vp9CodecInfo.videoFullRangeFlag
            };
          }
        }
        ;
        break;
      case "av1":
        {
          if (info.av1CodecInfo) {
            return {
              primaries: COLOR_PRIMARIES_MAP_INVERSE[info.av1CodecInfo.colourPrimaries],
              transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[info.av1CodecInfo.transferCharacteristics],
              matrix: MATRIX_COEFFICIENTS_MAP_INVERSE[info.av1CodecInfo.matrixCoefficients],
              fullRange: !!info.av1CodecInfo.videoFullRangeFlag
            };
          }
        }
        ;
        break;
      case "prores":
        {
          if (info.proresCodecInfo) {
            return {
              primaries: COLOR_PRIMARIES_MAP_INVERSE[info.proresCodecInfo.colourPrimaries],
              transfer: TRANSFER_CHARACTERISTICS_MAP_INVERSE[info.proresCodecInfo.transferCharacteristics],
              matrix: info.proresCodecInfo.matrixCoefficients === 0 ? void 0 : MATRIX_COEFFICIENTS_MAP_INVERSE[info.proresCodecInfo.matrixCoefficients],
              fullRange: info.proresCodecInfo.fullRange
            };
          }
        }
        ;
        break;
    }
    return {
      primaries: void 0,
      transfer: void 0,
      matrix: void 0,
      fullRange: void 0
    };
  };
  var extractAudioCodecString = (trackInfo) => {
    const { codec, codecDescription, aacCodecInfo, dtsFormat } = trackInfo;
    if (codec === "aac") {
      if (!aacCodecInfo) {
        throw new TypeError("AAC codec info must be provided.");
      }
      if (aacCodecInfo.isMpeg2) {
        return "mp4a.67";
      } else {
        let objectType;
        if (aacCodecInfo.objectType !== null) {
          objectType = aacCodecInfo.objectType;
        } else {
          const audioSpecificConfig = parseAacAudioSpecificConfig(codecDescription);
          objectType = audioSpecificConfig.objectType;
        }
        return `mp4a.40.${objectType}`;
      }
    } else if (codec === "mp3") {
      return "mp3";
    } else if (codec === "opus") {
      return "opus";
    } else if (codec === "vorbis") {
      return "vorbis";
    } else if (codec === "flac") {
      return "flac";
    } else if (codec === "ac3") {
      return "ac-3";
    } else if (codec === "eac3") {
      return "ec-3";
    } else if (codec === "dts") {
      return dtsFormat ?? "dtsc";
    } else if (codec === "truehd") {
      return "mlpa";
    } else if (codec && PCM_AUDIO_CODECS.includes(codec)) {
      return codec;
    }
    throw new TypeError(`Unhandled codec '${codec}'.`);
  };
  var getAudioPreRollDuration = (codec, decoderConfig) => {
    switch (codec) {
      case "aac": {
        if (!decoderConfig.description) {
          return 1024 / decoderConfig.sampleRate;
        }
        const audioSpecificConfig = parseAacAudioSpecificConfig(toUint8Array(decoderConfig.description));
        if (audioSpecificConfig.coreSampleRate === null) {
          throw new Error("Invalid AAC sampling frequency index.");
        }
        return audioSpecificConfig.frameLength / audioSpecificConfig.coreSampleRate;
      }
      case "opus": {
        return OPUS_PRE_ROLL_DURATION;
      }
      case "mp3": {
        const { sampleRate, numberOfChannels } = decoderConfig;
        const isMpeg1 = sampleRate >= 32e3;
        const frameSamples = isMpeg1 ? 1152 : 576;
        const minBitrate = isMpeg1 ? 32e3 : 8e3;
        const maxMainDataBegin = isMpeg1 ? 511 : 255;
        const sideInfoSize = isMpeg1 ? numberOfChannels === 1 ? 17 : 32 : numberOfChannels === 1 ? 9 : 17;
        const minFrameSize = Math.floor(frameSamples / 8 * minBitrate / sampleRate);
        const minMainDataSize = minFrameSize - MP3_FRAME_HEADER_SIZE - sideInfoSize;
        const frameCount = 1 + Math.ceil(maxMainDataBegin / minMainDataSize);
        return frameCount * frameSamples / sampleRate;
      }
      case "vorbis": {
        assert(decoderConfig.description);
        const bytes2 = toUint8Array(decoderConfig.description);
        let pos = 1;
        let lacedLengthsLeft = 2;
        while (lacedLengthsLeft > 0) {
          if (bytes2[pos++] < 255) {
            lacedLengthsLeft--;
          }
        }
        const blockSizeByte = bytes2[pos + 28];
        const longBlockSize = 1 << (blockSizeByte >> 4);
        return longBlockSize / 2 / decoderConfig.sampleRate;
      }
      case "ac3":
      case "eac3": {
        return 256 / decoderConfig.sampleRate;
      }
      case "dts": {
        return 512 / decoderConfig.sampleRate;
      }
      case "flac":
      case "truehd":
      case "pcm-s16":
      case "pcm-s16be":
      case "pcm-s24":
      case "pcm-s24be":
      case "pcm-s32":
      case "pcm-s32be":
      case "pcm-f32":
      case "pcm-f32be":
      case "pcm-f64":
      case "pcm-f64be":
      case "pcm-u8":
      case "pcm-s8":
      case "ulaw":
      case "alaw": {
        return 0;
      }
      default: {
        assertNever(codec);
        assert(false);
      }
    }
  };
  var OPUS_SAMPLE_RATE = 48e3;
  var OPUS_PRE_ROLL_DURATION = 0.4;
  var PCM_CODEC_REGEX = /^pcm-([usf])(\d+)(be)?$/;
  var parsePcmCodec = (codec) => {
    assert(PCM_AUDIO_CODECS.includes(codec));
    if (codec === "ulaw") {
      return { dataType: "ulaw", sampleSize: 1, littleEndian: true, silentValue: 255 };
    } else if (codec === "alaw") {
      return { dataType: "alaw", sampleSize: 1, littleEndian: true, silentValue: 213 };
    }
    const match = PCM_CODEC_REGEX.exec(codec);
    assert(match);
    let dataType;
    if (match[1] === "u") {
      dataType = "unsigned";
    } else if (match[1] === "s") {
      dataType = "signed";
    } else {
      dataType = "float";
    }
    const sampleSize = Number(match[2]) / 8;
    const littleEndian = match[3] !== "be";
    const silentValue = codec === "pcm-u8" ? 2 ** 7 : 0;
    return { dataType, sampleSize, littleEndian, silentValue };
  };
  var inferCodecFromCodecString = (codecString) => {
    if (codecString.startsWith("avc1") || codecString.startsWith("avc3")) {
      return "avc";
    } else if (codecString.startsWith("hev1") || codecString.startsWith("hvc1")) {
      return "hevc";
    } else if (codecString === "vp8") {
      return "vp8";
    } else if (codecString.startsWith("vp09")) {
      return "vp9";
    } else if (codecString.startsWith("av01")) {
      return "av1";
    } else if (PRORES_FOURCCS.includes(codecString)) {
      return "prores";
    }
    if (codecString === "mp3" || codecString === "mp4a.69" || codecString === "mp4a.6B" || codecString === "mp4a.6b" || codecString === "mp4a.40.34") {
      return "mp3";
    } else if (codecString.startsWith("mp4a.40.") || codecString === "mp4a.67") {
      return "aac";
    } else if (codecString === "opus" || codecString === "Opus") {
      return "opus";
    } else if (codecString === "vorbis") {
      return "vorbis";
    } else if (codecString === "flac" || codecString === "fLaC") {
      return "flac";
    } else if (codecString === "ac-3" || codecString === "ac3") {
      return "ac3";
    } else if (codecString === "ec-3" || codecString === "eac3") {
      return "eac3";
    } else if (DTS_FOURCCS.includes(codecString)) {
      return "dts";
    } else if (codecString === "mlpa") {
      return "truehd";
    } else if (codecString === "ulaw") {
      return "ulaw";
    } else if (codecString === "alaw") {
      return "alaw";
    } else if (PCM_CODEC_REGEX.test(codecString)) {
      return codecString;
    }
    if (codecString === "webvtt") {
      return "webvtt";
    }
    return null;
  };
  var VALID_VIDEO_CODEC_STRING_PREFIXES = ["avc1", "avc3", "hev1", "hvc1", "vp8", "vp09", "av01", ...PRORES_FOURCCS];
  var AVC_CODEC_STRING_REGEX = /^(avc1|avc3)\.[0-9a-fA-F]{6}$/;
  var HEVC_CODEC_STRING_REGEX = /^(hev1|hvc1)\.(?:[ABC]?\d+)\.[0-9a-fA-F]{1,8}\.[LH]\d+(?:\.[0-9a-fA-F]{1,2}){0,6}$/;
  var VP9_CODEC_STRING_REGEX = /^vp09(?:\.\d{2}){3}(?:(?:\.\d{2}){5})?$/;
  var AV1_CODEC_STRING_REGEX = /^av01\.\d\.\d{2}[MH]\.\d{2}(?:\.\d\.\d{3}\.\d{2}\.\d{2}\.\d{2}\.\d)?$/;
  var validateVideoChunkMetadata = (metadata, trackCodec) => {
    if (!metadata) {
      throw new TypeError("Video chunk metadata must be provided.");
    }
    if (typeof metadata !== "object") {
      throw new TypeError("Video chunk metadata must be an object.");
    }
    if (!metadata.decoderConfig) {
      throw new TypeError("Video chunk metadata must include a decoder configuration.");
    }
    if (typeof metadata.decoderConfig !== "object") {
      throw new TypeError("Video chunk metadata decoder configuration must be an object.");
    }
    if (typeof metadata.decoderConfig.codec !== "string") {
      throw new TypeError("Video chunk metadata decoder configuration must specify a codec string.");
    }
    if (!VALID_VIDEO_CODEC_STRING_PREFIXES.some((prefix) => metadata.decoderConfig.codec.startsWith(prefix))) {
      throw new TypeError("Video chunk metadata decoder configuration codec string must be a valid video codec string as specified in the Mediabunny Codec Registry.");
    }
    if (!Number.isInteger(metadata.decoderConfig.codedWidth) || metadata.decoderConfig.codedWidth <= 0) {
      throw new TypeError("Video chunk metadata decoder configuration must specify a valid codedWidth (positive integer).");
    }
    if (!Number.isInteger(metadata.decoderConfig.codedHeight) || metadata.decoderConfig.codedHeight <= 0) {
      throw new TypeError("Video chunk metadata decoder configuration must specify a valid codedHeight (positive integer).");
    }
    if (metadata.decoderConfig.displayAspectWidth !== void 0 && (!Number.isInteger(metadata.decoderConfig.displayAspectWidth) || metadata.decoderConfig.displayAspectWidth <= 0)) {
      throw new TypeError("Video chunk metadata decoder configuration displayAspectWidth, when defined, must be a positive integer.");
    }
    if (metadata.decoderConfig.displayAspectHeight !== void 0 && (!Number.isInteger(metadata.decoderConfig.displayAspectHeight) || metadata.decoderConfig.displayAspectHeight <= 0)) {
      throw new TypeError("Video chunk metadata decoder configuration displayAspectHeight, when defined, must be a positive integer.");
    }
    if (metadata.decoderConfig.displayAspectWidth !== void 0 !== (metadata.decoderConfig.displayAspectHeight !== void 0)) {
      throw new TypeError("Video chunk metadata decoder configuration must specify both displayAspectWidth and displayAspectHeight, or neither.");
    }
    if (metadata.decoderConfig.description !== void 0) {
      if (!isAllowSharedBufferSource(metadata.decoderConfig.description)) {
        throw new TypeError("Video chunk metadata decoder configuration description, when defined, must be an ArrayBuffer or an ArrayBuffer view.");
      }
    }
    if (metadata.decoderConfig.colorSpace !== void 0) {
      const { colorSpace } = metadata.decoderConfig;
      if (typeof colorSpace !== "object") {
        throw new TypeError("Video chunk metadata decoder configuration colorSpace, when provided, must be an object.");
      }
      const primariesValues = Object.keys(COLOR_PRIMARIES_MAP);
      if (colorSpace.primaries != null && !primariesValues.includes(colorSpace.primaries)) {
        throw new TypeError(`Video chunk metadata decoder configuration colorSpace primaries, when defined, must be one of ${primariesValues.join(", ")}.`);
      }
      const transferValues = Object.keys(TRANSFER_CHARACTERISTICS_MAP);
      if (colorSpace.transfer != null && !transferValues.includes(colorSpace.transfer)) {
        throw new TypeError(`Video chunk metadata decoder configuration colorSpace transfer, when defined, must be one of ${transferValues.join(", ")}.`);
      }
      const matrixValues = Object.keys(MATRIX_COEFFICIENTS_MAP);
      if (colorSpace.matrix != null && !matrixValues.includes(colorSpace.matrix)) {
        throw new TypeError(`Video chunk metadata decoder configuration colorSpace matrix, when defined, must be one of ${matrixValues.join(", ")}.`);
      }
      if (colorSpace.fullRange != null && typeof colorSpace.fullRange !== "boolean") {
        throw new TypeError("Video chunk metadata decoder configuration colorSpace fullRange, when defined, must be a boolean.");
      }
    }
    if (metadata.decoderConfig.codec.startsWith("avc1") || metadata.decoderConfig.codec.startsWith("avc3")) {
      if (!AVC_CODEC_STRING_REGEX.test(metadata.decoderConfig.codec)) {
        throw new TypeError("Video chunk metadata decoder configuration codec string for AVC must be a valid AVC codec string as specified in Section 3.4 of RFC 6381.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("hev1") || metadata.decoderConfig.codec.startsWith("hvc1")) {
      if (!HEVC_CODEC_STRING_REGEX.test(metadata.decoderConfig.codec)) {
        throw new TypeError("Video chunk metadata decoder configuration codec string for HEVC must be a valid HEVC codec string as specified in Section E.3 of ISO 14496-15.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("vp8")) {
      if (metadata.decoderConfig.codec !== "vp8") {
        throw new TypeError('Video chunk metadata decoder configuration codec string for VP8 must be "vp8".');
      }
    } else if (metadata.decoderConfig.codec.startsWith("vp09")) {
      if (!VP9_CODEC_STRING_REGEX.test(metadata.decoderConfig.codec)) {
        throw new TypeError('Video chunk metadata decoder configuration codec string for VP9 must be a valid VP9 codec string as specified in Section "Codecs Parameter String" of https://www.webmproject.org/vp9/mp4/.');
      }
    } else if (metadata.decoderConfig.codec.startsWith("av01")) {
      if (!AV1_CODEC_STRING_REGEX.test(metadata.decoderConfig.codec)) {
        throw new TypeError('Video chunk metadata decoder configuration codec string for AV1 must be a valid AV1 codec string as specified in Section "Codecs Parameter String" of https://aomediacodec.github.io/av1-isobmff/.');
      }
    } else if (PRORES_FOURCCS.some((x) => metadata.decoderConfig.codec.startsWith(x))) {
      if (!PRORES_FOURCCS.some((x) => metadata.decoderConfig.codec === x)) {
        throw new TypeError(`Video chunk metadata decoder configuration codec string for ProRes must be one of the valid ProRes four-character codes: ${PRORES_FOURCCS.join(", ")}.`);
      }
    }
    if (trackCodec !== null && inferCodecFromCodecString(metadata.decoderConfig.codec) !== trackCodec) {
      throw new TypeError(`Video chunk metadata decoder configuration codec string '${metadata.decoderConfig.codec}' does not fit to the track codec '${trackCodec}'.`);
    }
  };
  var VALID_AUDIO_CODEC_STRING_PREFIXES = [
    "mp4a",
    "mp3",
    "opus",
    "vorbis",
    "flac",
    "ulaw",
    "alaw",
    "pcm",
    "ac-3",
    "ec-3",
    "dts",
    "mlpa"
  ];
  var validateAudioChunkMetadata = (metadata, trackCodec) => {
    if (!metadata) {
      throw new TypeError("Audio chunk metadata must be provided.");
    }
    if (typeof metadata !== "object") {
      throw new TypeError("Audio chunk metadata must be an object.");
    }
    if (!metadata.decoderConfig) {
      throw new TypeError("Audio chunk metadata must include a decoder configuration.");
    }
    if (typeof metadata.decoderConfig !== "object") {
      throw new TypeError("Audio chunk metadata decoder configuration must be an object.");
    }
    if (typeof metadata.decoderConfig.codec !== "string") {
      throw new TypeError("Audio chunk metadata decoder configuration must specify a codec string.");
    }
    if (!VALID_AUDIO_CODEC_STRING_PREFIXES.some((prefix) => metadata.decoderConfig.codec.startsWith(prefix))) {
      throw new TypeError("Audio chunk metadata decoder configuration codec string must be a valid audio codec string as specified in the Mediabunny Codec Registry.");
    }
    if (!Number.isInteger(metadata.decoderConfig.sampleRate) || metadata.decoderConfig.sampleRate <= 0) {
      throw new TypeError("Audio chunk metadata decoder configuration must specify a valid sampleRate (positive integer).");
    }
    if (!Number.isInteger(metadata.decoderConfig.numberOfChannels) || metadata.decoderConfig.numberOfChannels <= 0) {
      throw new TypeError("Audio chunk metadata decoder configuration must specify a valid numberOfChannels (positive integer).");
    }
    if (metadata.decoderConfig.description !== void 0) {
      if (!isAllowSharedBufferSource(metadata.decoderConfig.description)) {
        throw new TypeError("Audio chunk metadata decoder configuration description, when defined, must be an ArrayBuffer or an ArrayBuffer view.");
      }
    }
    if (metadata.decoderConfig.codec.startsWith("mp4a") && metadata.decoderConfig.codec !== "mp4a.69" && metadata.decoderConfig.codec !== "mp4a.6B" && metadata.decoderConfig.codec !== "mp4a.6b") {
      const validStrings = [
        "mp4a.40.2",
        "mp4a.40.02",
        "mp4a.40.5",
        "mp4a.40.05",
        "mp4a.40.29",
        "mp4a.40.42",
        "mp4a.67"
      ];
      if (!validStrings.includes(metadata.decoderConfig.codec)) {
        throw new TypeError("Audio chunk metadata decoder configuration codec string for AAC must be a valid AAC codec string as specified in https://www.w3.org/TR/webcodecs-aac-codec-registration/.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("mp3") || metadata.decoderConfig.codec.startsWith("mp4a")) {
      if (metadata.decoderConfig.codec !== "mp3" && metadata.decoderConfig.codec !== "mp4a.69" && metadata.decoderConfig.codec !== "mp4a.6B" && metadata.decoderConfig.codec !== "mp4a.6b") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for MP3 must be "mp3", "mp4a.69" or "mp4a.6B".');
      }
    } else if (metadata.decoderConfig.codec.startsWith("opus")) {
      if (metadata.decoderConfig.codec !== "opus") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for Opus must be "opus".');
      }
      if (metadata.decoderConfig.description && metadata.decoderConfig.description.byteLength < 18) {
        throw new TypeError("Audio chunk metadata decoder configuration description, when specified, is expected to be an Identification Header as specified in Section 5.1 of RFC 7845.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("vorbis")) {
      if (metadata.decoderConfig.codec !== "vorbis") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for Vorbis must be "vorbis".');
      }
      if (!metadata.decoderConfig.description) {
        throw new TypeError("Audio chunk metadata decoder configuration for Vorbis must include a description, which is expected to adhere to the format described in https://www.w3.org/TR/webcodecs-vorbis-codec-registration/.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("flac")) {
      if (metadata.decoderConfig.codec !== "flac") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for FLAC must be "flac".');
      }
      const minDescriptionSize = 4 + 4 + 34;
      if (!metadata.decoderConfig.description || metadata.decoderConfig.description.byteLength < minDescriptionSize) {
        throw new TypeError("Audio chunk metadata decoder configuration for FLAC must include a description, which is expected to adhere to the format described in https://www.w3.org/TR/webcodecs-flac-codec-registration/.");
      }
    } else if (metadata.decoderConfig.codec.startsWith("ac-3") || metadata.decoderConfig.codec.startsWith("ac3")) {
      if (metadata.decoderConfig.codec !== "ac-3") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for AC-3 must be "ac-3".');
      }
    } else if (metadata.decoderConfig.codec.startsWith("ec-3") || metadata.decoderConfig.codec.startsWith("eac3")) {
      if (metadata.decoderConfig.codec !== "ec-3") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for EC-3 must be "ec-3".');
      }
    } else if (metadata.decoderConfig.codec.startsWith("dts")) {
      if (!DTS_FOURCCS.includes(metadata.decoderConfig.codec)) {
        throw new TypeError(`Audio chunk metadata decoder configuration codec string for DTS must be one of the following four-character codes: ${DTS_FOURCCS.join(", ")}.`);
      }
    } else if (metadata.decoderConfig.codec.startsWith("mlpa")) {
      if (metadata.decoderConfig.codec !== "mlpa") {
        throw new TypeError('Audio chunk metadata decoder configuration codec string for TrueHD must be "mlpa".');
      }
    } else if (metadata.decoderConfig.codec.startsWith("pcm") || metadata.decoderConfig.codec.startsWith("ulaw") || metadata.decoderConfig.codec.startsWith("alaw")) {
      if (!PCM_AUDIO_CODECS.includes(metadata.decoderConfig.codec)) {
        throw new TypeError(`Audio chunk metadata decoder configuration codec string for PCM must be one of the supported PCM codecs (${PCM_AUDIO_CODECS.join(", ")}).`);
      }
    }
    if (trackCodec !== null && inferCodecFromCodecString(metadata.decoderConfig.codec) !== trackCodec) {
      throw new TypeError(`Audio chunk metadata decoder configuration codec string '${metadata.decoderConfig.codec}' does not fit to the track codec '${trackCodec}'.`);
    }
  };
  var validateSubtitleMetadata = (metadata) => {
    if (!metadata) {
      throw new TypeError("Subtitle metadata must be provided.");
    }
    if (typeof metadata !== "object") {
      throw new TypeError("Subtitle metadata must be an object.");
    }
    if (!metadata.config) {
      throw new TypeError("Subtitle metadata must include a config object.");
    }
    if (typeof metadata.config !== "object") {
      throw new TypeError("Subtitle metadata config must be an object.");
    }
    if (typeof metadata.config.description !== "string") {
      throw new TypeError("Subtitle metadata config description must be a string.");
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/muxer.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Muxer = class {
    constructor(output) {
      this.mutex = new AsyncMutex();
      this.trackPacketOrderValidators = /* @__PURE__ */ new WeakMap();
      this.output = output;
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async onTrackClose(track) {
    }
    validateTimestamp(track, timestampInSeconds, isKeyPacket) {
      let validator = this.trackPacketOrderValidators.get(track);
      if (!validator) {
        validator = new PacketOrderValidator();
        this.trackPacketOrderValidators.set(track, validator);
      }
      const type = isKeyPacket ? "key" : "delta";
      if (validator.digest(timestampInSeconds, type)) {
        return;
      }
      if (validator.maxTimestamp === null) {
        throw new Error("First packet must be a key packet.");
      }
      const largestTimestamp = type === "key" ? validator.maxTimestamp : validator.maxTimestampBeforeLastKeyPacket;
      throw new Error(`Timestamps cannot be smaller than the largest timestamp of the previous GOP (a GOP begins with a key packet and ends right before the next key packet). Got ${timestampInSeconds}s, but largest timestamp is ${largestTimestamp}s.`);
    }
  };
  var PacketOrderValidator = class {
    constructor() {
      this.maxTimestamp = null;
      this.maxTimestampBeforeLastKeyPacket = null;
    }
    check(timestamp, type) {
      if (this.maxTimestamp === null) {
        return type === "key";
      }
      const maxTimestampOfPreviousGop = type === "key" ? this.maxTimestamp : this.maxTimestampBeforeLastKeyPacket;
      return maxTimestampOfPreviousGop === null || timestamp >= maxTimestampOfPreviousGop;
    }
    digest(timestamp, type) {
      if (!this.check(timestamp, type)) {
        return false;
      }
      if (type === "key") {
        this.maxTimestampBeforeLastKeyPacket = this.maxTimestamp;
      }
      this.maxTimestamp = Math.max(this.maxTimestamp ?? -Infinity, timestamp);
      return true;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/isobmff/isobmff-boxes.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var IsobmffBoxWriter = class {
    constructor(writer) {
      this.writer = writer;
      this.helper = new Uint8Array(8);
      this.helperView = new DataView(this.helper.buffer);
      this.offsets = /* @__PURE__ */ new WeakMap();
    }
    writeU32(value) {
      this.helperView.setUint32(0, value, false);
      this.writer.write(this.helper.subarray(0, 4));
    }
    writeU64(value) {
      this.helperView.setUint32(0, Math.floor(value / 2 ** 32), false);
      this.helperView.setUint32(4, value, false);
      this.writer.write(this.helper.subarray(0, 8));
    }
    writeAscii(text) {
      for (let i = 0; i < text.length; i++) {
        this.helperView.setUint8(i % 8, text.charCodeAt(i));
        if (i % 8 === 7)
          this.writer.write(this.helper);
      }
      if (text.length % 8 !== 0) {
        this.writer.write(this.helper.subarray(0, text.length % 8));
      }
    }
    writeBox(box2) {
      this.offsets.set(box2, this.writer.getPos());
      if (box2.contents && !box2.children) {
        this.writeBoxHeader(box2, box2.size ?? box2.contents.byteLength + 8);
        this.writer.write(box2.contents);
      } else {
        const startPos = this.writer.getPos();
        this.writeBoxHeader(box2, 0);
        if (box2.contents)
          this.writer.write(box2.contents);
        if (box2.children) {
          for (const child of box2.children)
            if (child)
              this.writeBox(child);
        }
        const endPos = this.writer.getPos();
        const size = box2.size ?? endPos - startPos;
        this.writer.seek(startPos);
        this.writeBoxHeader(box2, size);
        this.writer.seek(endPos);
      }
    }
    writeBoxHeader(box2, size) {
      this.writeU32(box2.largeSize ? 1 : size);
      this.writeAscii(box2.type);
      if (box2.largeSize)
        this.writeU64(size);
    }
    measureBoxHeader(box2) {
      return 8 + (box2.largeSize ? 8 : 0);
    }
    patchBox(box2) {
      const boxOffset = this.offsets.get(box2);
      assert(boxOffset !== void 0);
      const endPos = this.writer.getPos();
      this.writer.seek(boxOffset);
      this.writeBox(box2);
      this.writer.seek(endPos);
    }
    measureBox(box2) {
      if (box2.contents && !box2.children) {
        const headerSize = this.measureBoxHeader(box2);
        return headerSize + box2.contents.byteLength;
      } else {
        let result = this.measureBoxHeader(box2);
        if (box2.contents)
          result += box2.contents.byteLength;
        if (box2.children) {
          for (const child of box2.children)
            if (child)
              result += this.measureBox(child);
        }
        return result;
      }
    }
  };
  var bytes = /* @__PURE__ */ new Uint8Array(8);
  var view = /* @__PURE__ */ new DataView(bytes.buffer);
  var u8 = (value) => {
    return [(value % 256 + 256) % 256];
  };
  var u16 = (value) => {
    view.setUint16(0, value, false);
    return [bytes[0], bytes[1]];
  };
  var i16 = (value) => {
    view.setInt16(0, value, false);
    return [bytes[0], bytes[1]];
  };
  var u24 = (value) => {
    view.setUint32(0, value, false);
    return [bytes[1], bytes[2], bytes[3]];
  };
  var u32 = (value) => {
    view.setUint32(0, value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3]];
  };
  var i32 = (value) => {
    view.setInt32(0, value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3]];
  };
  var u64 = (value) => {
    view.setUint32(0, Math.floor(value / 2 ** 32), false);
    view.setUint32(4, value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7]];
  };
  var i64 = (value) => {
    view.setInt32(0, Math.floor(value / 2 ** 32), false);
    view.setUint32(4, value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7]];
  };
  var f64 = (value) => {
    view.setFloat64(0, value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7]];
  };
  var fixed_8_8 = (value) => {
    view.setInt16(0, 2 ** 8 * value, false);
    return [bytes[0], bytes[1]];
  };
  var fixed_16_16 = (value) => {
    view.setInt32(0, 2 ** 16 * value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3]];
  };
  var fixed_2_30 = (value) => {
    view.setInt32(0, 2 ** 30 * value, false);
    return [bytes[0], bytes[1], bytes[2], bytes[3]];
  };
  var variableUnsignedInt = (value, byteLength) => {
    const bytes2 = [];
    let remaining = value;
    do {
      let byte = remaining & 127;
      remaining >>= 7;
      if (bytes2.length > 0) {
        byte |= 128;
      }
      bytes2.push(byte);
      if (byteLength !== void 0) {
        byteLength--;
      }
    } while (remaining > 0 || byteLength);
    return bytes2.reverse();
  };
  var ascii = (text, nullTerminated = false) => {
    const bytes2 = Array(text.length).fill(null).map((_, i) => text.charCodeAt(i));
    if (nullTerminated)
      bytes2.push(0);
    return bytes2;
  };
  var matrixToBytes = (matrix) => {
    return [
      fixed_16_16(matrix[0]),
      fixed_16_16(matrix[1]),
      fixed_2_30(matrix[2]),
      fixed_16_16(matrix[3]),
      fixed_16_16(matrix[4]),
      fixed_2_30(matrix[5]),
      fixed_16_16(matrix[6]),
      fixed_16_16(matrix[7]),
      fixed_2_30(matrix[8])
    ];
  };
  var box = (type, contents, children) => ({
    type,
    contents: contents && new Uint8Array(contents.flat(10)),
    children
  });
  var fullBox = (type, version, flags, contents, children) => box(type, [u8(version), u24(flags), contents ?? []], children);
  var ftyp = (details) => {
    const minorVersion = 512;
    if (details.isQuickTime) {
      return box("ftyp", [
        ascii("qt  "),
        // Major brand
        u32(minorVersion),
        // Minor version
        // Compatible brands
        ascii("qt  ")
      ]);
    }
    if (details.fragmented) {
      if (details.cmaf) {
        return box("ftyp", [
          ascii("iso5"),
          // Major brand
          u32(minorVersion),
          // Minor version
          // Compatible brands
          ascii("iso5"),
          ascii("iso6"),
          ascii("mp41"),
          ascii("cmfc"),
          ascii("dash")
        ]);
      } else {
        return box("ftyp", [
          ascii("iso5"),
          // Major brand
          u32(minorVersion),
          // Minor version
          // Compatible brands
          ascii("iso5"),
          ascii("iso6"),
          ascii("mp41")
        ]);
      }
    }
    return box("ftyp", [
      ascii("isom"),
      // Major brand
      u32(minorVersion),
      // Minor version
      // Compatible brands
      ascii("isom"),
      details.holdsAvc ? ascii("avc1") : [],
      ascii("mp41")
    ]);
  };
  var styp = () => box("styp", [
    ascii("iso5"),
    // Major brand
    u32(0),
    // Minor version
    // Compatible brands
    ascii("iso5"),
    ascii("iso6"),
    ascii("mp41"),
    ascii("cmfc"),
    ascii("dash")
  ]);
  var sidx = (muxer, referencedSize) => {
    assert(referencedSize < 2 ** 31);
    const earliestPresentationTime = Math.max(0, muxer.minWrittenTimestamp);
    let duration = Math.max(0, muxer.maxWrittenEndTimestamp - earliestPresentationTime);
    if (!Number.isFinite(duration)) {
      duration = 0;
    }
    const durationInTimescale = intoTimescale(duration, GLOBAL_TIMESCALE);
    if (durationInTimescale >= 2 ** 32) {
      throw new Error("CMAF segments must be shorter than 20.712612 hours.");
    }
    return fullBox("sidx", 1, 0, [
      u32(1),
      // Reference ID
      u32(GLOBAL_TIMESCALE),
      // Timescale
      u64(intoTimescale(earliestPresentationTime, GLOBAL_TIMESCALE)),
      // Earliest presentation time
      u64(0),
      // First offset
      u16(0),
      // Reserved
      u16(1),
      // Reference count
      u32(referencedSize),
      // Reference type (0) + referenced size
      u32(durationInTimescale),
      // Subsegment duration
      u32(0)
      // Starts with SAP + SAP type + SAP delta time (no information provided)
    ]);
  };
  var mdat = (reserveLargeSize) => ({ type: "mdat", largeSize: reserveLargeSize });
  var free = (size) => ({ type: "free", size });
  var moov = (muxer) => {
    return box("moov", void 0, [
      mvhd(muxer.creationTime, muxer.trackDatas),
      ...muxer.trackDatas.map((x) => trak(x, muxer.creationTime)),
      muxer.isFragmented ? mvex(muxer.trackDatas) : null,
      udta(muxer)
    ]);
  };
  var mvhd = (creationTime, trackDatas) => {
    const duration = Math.max(0, ...trackDatas.map((trackData) => (
      // Round separately to match the edit list
      Math.max(0, intoTimescale(presentationSpan(trackData), GLOBAL_TIMESCALE) + intoTimescale(trackData.startTimestampOffset ?? 0, GLOBAL_TIMESCALE))
    )));
    const nextTrackId = Math.max(0, ...trackDatas.map((x) => x.track.id)) + 1;
    const needsU64 = !isU32(creationTime) || !isU32(duration);
    const u32OrU64 = needsU64 ? u64 : u32;
    return fullBox("mvhd", +needsU64, 0, [
      u32OrU64(creationTime),
      // Creation time
      u32OrU64(creationTime),
      // Modification time
      u32(GLOBAL_TIMESCALE),
      // Timescale
      u32OrU64(duration),
      // Duration
      fixed_16_16(1),
      // Preferred rate
      fixed_8_8(1),
      // Preferred volume
      Array(10).fill(0),
      // Reserved
      matrixToBytes(IDENTITY_MATRIX),
      // Matrix
      Array(24).fill(0),
      // Pre-defined
      u32(nextTrackId)
      // Next track ID
    ]);
  };
  var trak = (trackData, creationTime) => {
    const trackMetadata = getTrackMetadata(trackData);
    const needsEditList = trackData.startTimestampOffset !== null && trackData.startTimestampOffset !== 0;
    return box("trak", void 0, [
      tkhd(trackData, creationTime),
      needsEditList ? edts(trackData) : null,
      mdia(trackData, creationTime),
      trackMetadata.name !== void 0 ? box("udta", void 0, [
        box("name", [
          ...textEncoder.encode(trackMetadata.name)
        ])
      ]) : null
    ]);
  };
  var tkhd = (trackData, creationTime) => {
    const durationInGlobalTimescale = Math.max(0, intoTimescale(presentationSpan(trackData), GLOBAL_TIMESCALE) + intoTimescale(trackData.startTimestampOffset ?? 0, GLOBAL_TIMESCALE));
    const needsU64 = !isU32(creationTime) || !isU32(durationInGlobalTimescale);
    const u32OrU64 = needsU64 ? u64 : u32;
    let matrix;
    if (trackData.type === "video" && trackData.track.metadata.transformationMatrix) {
      matrix = trackData.track.metadata.transformationMatrix;
    } else if (trackData.type === "video") {
      const { rotation, flip } = trackData.track.metadata;
      const linear = multiplyMatrices(rotationMatrix(rotation ?? 0), scaleMatrix(flip ? -1 : 1, 1));
      matrix = centeredTransformationMatrix(linear, trackData.info.width, trackData.info.height);
    } else {
      matrix = IDENTITY_MATRIX;
    }
    let flags = 2;
    if (trackData.track.metadata.disposition?.default !== false) {
      flags |= 1;
    }
    const alternateGroup = trackData.type === "video" ? 0 : trackData.type === "audio" ? 1 : trackData.type === "subtitle" ? 2 : assertNever(trackData);
    return fullBox("tkhd", +needsU64, flags, [
      u32OrU64(creationTime),
      // Creation time
      u32OrU64(creationTime),
      // Modification time
      u32(trackData.track.id),
      // Track ID
      u32(0),
      // Reserved
      u32OrU64(durationInGlobalTimescale),
      // Duration
      Array(8).fill(0),
      // Reserved
      u16(0),
      // Layer
      u16(alternateGroup),
      // Alternate group
      fixed_8_8(trackData.type === "audio" ? 1 : 0),
      // Volume
      u16(0),
      // Reserved
      matrixToBytes(matrix),
      // Matrix
      fixed_16_16(trackData.type === "video" ? trackData.info.width : 0),
      // Track width
      fixed_16_16(trackData.type === "video" ? trackData.info.height : 0)
      // Track height
    ]);
  };
  var edts = (trackData) => {
    const offset = trackData.startTimestampOffset;
    assert(offset !== null);
    if (offset > 0) {
      const startOffset = intoTimescale(offset, GLOBAL_TIMESCALE);
      const mediaDuration = intoTimescale(presentationSpan(trackData), GLOBAL_TIMESCALE);
      const needs64Bits = !isU32(startOffset) || !isU32(mediaDuration);
      const u32OrU64 = needs64Bits ? u64 : u32;
      const i32OrI64 = needs64Bits ? i64 : i32;
      return box("edts", void 0, [
        fullBox("elst", needs64Bits ? 1 : 0, 0, [
          u32(2),
          // Entry count
          // #1
          u32OrU64(startOffset),
          // Segment duration
          i32OrI64(-1),
          // Media time
          fixed_16_16(1),
          // Media rate
          // #2
          u32OrU64(mediaDuration),
          // Segment duration
          i32OrI64(0),
          // Media time
          fixed_16_16(1)
          // Media rate
        ])
      ]);
    } else {
      const mediaTime = intoTimescale(-offset, trackData.timescale);
      const mediaDuration = Math.max(0, intoTimescale(presentationSpan(trackData), GLOBAL_TIMESCALE) + intoTimescale(offset, GLOBAL_TIMESCALE));
      const needs64Bits = !isI32(mediaTime) || !isU32(mediaDuration);
      const u32OrU64 = needs64Bits ? u64 : u32;
      const i32OrI64 = needs64Bits ? i64 : i32;
      return box("edts", void 0, [
        fullBox("elst", needs64Bits ? 1 : 0, 0, [
          u32(1),
          // Entry count
          // #1
          u32OrU64(mediaDuration),
          // Segment duration
          i32OrI64(mediaTime),
          // Media time
          fixed_16_16(1)
          // Media rate
        ])
      ]);
    }
  };
  var mdia = (trackData, creationTime) => box("mdia", void 0, [
    mdhd(trackData, creationTime),
    hdlr(true, TRACK_TYPE_TO_COMPONENT_SUBTYPE[trackData.type], TRACK_TYPE_TO_HANDLER_NAME[trackData.type], void 0, trackData.muxer.isQuickTime),
    minf(trackData)
  ]);
  var mdhd = (trackData, creationTime) => {
    const localDuration = intoTimescale(presentationSpan(trackData), trackData.timescale);
    const needsU64 = !isU32(creationTime) || !isU32(localDuration);
    const u32OrU64 = needsU64 ? u64 : u32;
    return fullBox("mdhd", +needsU64, 0, [
      u32OrU64(creationTime),
      // Creation time
      u32OrU64(creationTime),
      // Modification time
      u32(trackData.timescale),
      // Timescale
      u32OrU64(localDuration),
      // Duration
      u16(getLanguageCodeInt(trackData.track.metadata.languageCode ?? UNDETERMINED_LANGUAGE)),
      // Language
      u16(0)
      // Quality
    ]);
  };
  var TRACK_TYPE_TO_COMPONENT_SUBTYPE = {
    video: "vide",
    audio: "soun",
    subtitle: "text"
  };
  var TRACK_TYPE_TO_HANDLER_NAME = {
    video: "MediabunnyVideoHandler",
    audio: "MediabunnySoundHandler",
    subtitle: "MediabunnyTextHandler"
  };
  var hdlr = (hasComponentType, handlerType, name, manufacturer = "\0\0\0\0", isQuickTime = false) => fullBox("hdlr", 0, 0, [
    hasComponentType ? ascii("mhlr") : u32(0),
    // Component type
    ascii(handlerType),
    // Component subtype
    ascii(manufacturer),
    // Component manufacturer
    u32(0),
    // Component flags
    u32(0),
    // Component flags mask
    isQuickTime ? [u8(name.length), ascii(name)] : ascii(name, true)
    // Component name, a Pascal string for QuickTime
  ]);
  var minf = (trackData) => box("minf", void 0, [
    TRACK_TYPE_TO_HEADER_BOX[trackData.type](),
    dinf(),
    stbl(trackData)
  ]);
  var vmhd = () => fullBox("vmhd", 0, 1, [
    u16(0),
    // Graphics mode
    u16(0),
    // Opcolor R
    u16(0),
    // Opcolor G
    u16(0)
    // Opcolor B
  ]);
  var smhd = () => fullBox("smhd", 0, 0, [
    u16(0),
    // Balance
    u16(0)
    // Reserved
  ]);
  var nmhd = () => fullBox("nmhd", 0, 0);
  var TRACK_TYPE_TO_HEADER_BOX = {
    video: vmhd,
    audio: smhd,
    subtitle: nmhd
  };
  var dinf = () => box("dinf", void 0, [
    dref()
  ]);
  var dref = () => fullBox("dref", 0, 0, [
    u32(1)
    // Entry count
  ], [
    url()
  ]);
  var url = () => fullBox("url ", 0, 1);
  var stbl = (trackData) => {
    const needsCtts = trackData.compositionTimeOffsetTable.length > 1 || trackData.compositionTimeOffsetTable.some((x) => x.sampleCompositionTimeOffset !== 0);
    return box("stbl", void 0, [
      stsd(trackData),
      stts(trackData),
      needsCtts ? ctts(trackData) : null,
      needsCtts ? cslg(trackData) : null,
      stsc(trackData),
      stsz(trackData),
      stco(trackData),
      stss(trackData),
      ...sgpdAndSbgp(trackData.samples, false)
    ]);
  };
  var stsd = (trackData) => {
    let sampleDescription;
    if (trackData.type === "video") {
      sampleDescription = videoSampleDescription(videoCodecToBoxName(trackData.track.source._codec, trackData.info.decoderConfig.codec), trackData);
    } else if (trackData.type === "audio") {
      const boxName = audioCodecToBoxName(trackData.track.source._codec, trackData.info.decoderConfig.codec, trackData.muxer.isQuickTime);
      assert(boxName);
      sampleDescription = soundSampleDescription(boxName, trackData);
    } else if (trackData.type === "subtitle") {
      sampleDescription = subtitleSampleDescription(SUBTITLE_CODEC_TO_BOX_NAME[trackData.track.source._codec], trackData);
    }
    assert(sampleDescription);
    return fullBox("stsd", 0, 0, [
      u32(1)
      // Entry count
    ], [
      sampleDescription
    ]);
  };
  var videoSampleDescription = (compressionType, trackData) => box(compressionType, [
    Array(6).fill(0),
    // Reserved
    u16(1),
    // Data reference index
    u16(0),
    // Pre-defined
    u16(0),
    // Reserved
    Array(12).fill(0),
    // Pre-defined
    u16(trackData.info.width),
    // Width
    u16(trackData.info.height),
    // Height
    u32(4718592),
    // Horizontal resolution
    u32(4718592),
    // Vertical resolution
    u32(0),
    // Reserved
    u16(1),
    // Frame count
    // Compressor name
    u8(VERSIONED_NAME.length),
    // Weird Pascal-style string
    ascii(VERSIONED_NAME),
    Array(31 - VERSIONED_NAME.length).fill(0),
    u16(trackData.info.hasAlphaChannel ? 32 : 24),
    // Depth
    i16(65535)
    // Pre-defined
  ], [
    VIDEO_CODEC_TO_CONFIGURATION_BOX[trackData.track.source._codec]?.(trackData) ?? null,
    pasp(trackData),
    colorSpaceIsEmpty(trackData.info.decoderConfig.colorSpace) ? null : colr(trackData),
    btrt(trackData)
  ]);
  var btrt = (trackData) => {
    if (trackData.avgBitrate === 0 && trackData.maxBitrate === 0) {
      return null;
    }
    return box("btrt", [
      u32(0),
      // Decoding buffer size (unknown)
      u32(trackData.maxBitrate),
      // Max bitrate
      u32(trackData.avgBitrate)
      // Average bitrate
    ]);
  };
  var pasp = (trackData) => {
    if (trackData.info.pixelAspectRatio.num === trackData.info.pixelAspectRatio.den) {
      return null;
    }
    return box("pasp", [
      u32(trackData.info.pixelAspectRatio.num),
      u32(trackData.info.pixelAspectRatio.den)
    ]);
  };
  var colr = (trackData) => {
    const colorSpace = trackData.info.decoderConfig.colorSpace;
    return box("colr", [
      // Colour type
      ascii(trackData.muxer.isQuickTime ? "nclc" : "nclx"),
      // Colour primaries
      u16(colorSpace?.primaries != null ? COLOR_PRIMARIES_MAP[colorSpace.primaries] : 2),
      // Transfer characteristics
      u16(colorSpace?.transfer != null ? TRANSFER_CHARACTERISTICS_MAP[colorSpace.transfer] : 2),
      // Matrix coefficients
      u16(colorSpace?.matrix != null ? MATRIX_COEFFICIENTS_MAP[colorSpace.matrix] : 2),
      // Full range flag
      trackData.muxer.isQuickTime ? [] : u8((colorSpace?.fullRange ? 1 : 0) << 7)
    ]);
  };
  var avcC = (trackData) => trackData.info.decoderConfig && box("avcC", [
    // For AVC, description is an AVCDecoderConfigurationRecord, so nothing else to do here
    ...toUint8Array(trackData.info.decoderConfig.description)
  ]);
  var hvcC = (trackData) => trackData.info.decoderConfig && box("hvcC", [
    // For HEVC, description is an HEVCDecoderConfigurationRecord, so nothing else to do here
    ...toUint8Array(trackData.info.decoderConfig.description)
  ]);
  var vpcC = (trackData) => {
    if (!trackData.info.decoderConfig) {
      return null;
    }
    const decoderConfig = trackData.info.decoderConfig;
    const parts = decoderConfig.codec.split(".");
    const profile = Number(parts[1]);
    const level = Number(parts[2]);
    const bitDepth = parts[3] ? Number(parts[3]) : 8;
    const chromaSubsampling = parts[4] ? Number(parts[4]) : 1;
    const videoFullRangeFlag = parts[8] ? Number(parts[8]) : Number(decoderConfig.colorSpace?.fullRange ?? 0);
    const thirdByte = (bitDepth << 4) + (chromaSubsampling << 1) + videoFullRangeFlag;
    const colourPrimaries = parts[5] ? Number(parts[5]) : decoderConfig.colorSpace?.primaries ? COLOR_PRIMARIES_MAP[decoderConfig.colorSpace.primaries] : 1;
    const transferCharacteristics = parts[6] ? Number(parts[6]) : decoderConfig.colorSpace?.transfer ? TRANSFER_CHARACTERISTICS_MAP[decoderConfig.colorSpace.transfer] : 1;
    const matrixCoefficients = parts[7] ? Number(parts[7]) : decoderConfig.colorSpace?.matrix ? MATRIX_COEFFICIENTS_MAP[decoderConfig.colorSpace.matrix] : 1;
    return fullBox("vpcC", 1, 0, [
      u8(profile),
      // Profile
      u8(level),
      // Level
      u8(thirdByte),
      // Bit depth, chroma subsampling, full range
      u8(colourPrimaries),
      // Colour primaries
      u8(transferCharacteristics),
      // Transfer characteristics
      u8(matrixCoefficients),
      // Matrix coefficients
      u16(0)
      // Codec initialization data size
    ]);
  };
  var av1C = (trackData) => {
    return box("av1C", generateAv1CodecConfigurationFromCodecString(trackData.info.decoderConfig.codec));
  };
  var soundSampleDescription = (compressionType, trackData) => {
    let version = 0;
    let contents;
    let sampleSizeInBits = 16;
    let sampleEntrySampleRate = trackData.info.sampleRate;
    let configurationBox = audioCodecToConfigurationBox(trackData.track.source._codec, trackData.muxer.isQuickTime)?.(trackData) ?? null;
    const isPcmCodec = PCM_AUDIO_CODECS.includes(trackData.track.source._codec);
    if (isPcmCodec) {
      const codec = trackData.track.source._codec;
      const { sampleSize } = parsePcmCodec(codec);
      sampleSizeInBits = 8 * sampleSize;
    } else if (trackData.track.source._codec === "flac") {
      const description = trackData.info.decoderConfig?.description;
      assert(description);
      const bitstream = new Bitstream(toUint8Array(description));
      bitstream.skipBits(167);
      sampleSizeInBits = bitstream.readBits(5) + 1;
      while (sampleEntrySampleRate >= 2 ** 16) {
        sampleEntrySampleRate = Math.floor(sampleEntrySampleRate / 2);
      }
    }
    if (trackData.muxer.isQuickTime && trackData.track.source._codec !== "truehd") {
      version = trackData.info.sampleRate < 2 ** 16 && trackData.info.numberOfChannels <= 2 ? 1 : 2;
    }
    if (version === 0) {
      contents = [
        Array(6).fill(0),
        // Reserved
        u16(1),
        // Data reference index
        u16(version),
        // Version
        u16(0),
        // Revision level
        u32(0),
        // Vendor
        u16(trackData.info.numberOfChannels),
        // Number of channels
        u16(sampleSizeInBits),
        // Sample size (bits)
        u16(0),
        // Compression ID
        u16(0),
        // Packet size
        trackData.track.source._codec === "truehd" ? u32(trackData.info.sampleRate) : [
          u16(sampleEntrySampleRate < 2 ** 16 ? sampleEntrySampleRate : 0),
          // Sample rate (upper)
          u16(0)
          // Sample rate (lower)
        ]
      ];
    } else if (version === 1) {
      const compressionId = isPcmCodec ? 0 : -2;
      contents = [
        Array(6).fill(0),
        // Reserved
        u16(1),
        // Data reference index
        u16(version),
        // Version
        u16(0),
        // Revision level
        u32(0),
        // Vendor
        u16(trackData.info.numberOfChannels),
        // Number of channels
        u16(Math.min(sampleSizeInBits, 16)),
        // Sample size (bits)
        i16(compressionId),
        // Compression ID
        u16(0),
        // Packet size
        u16(trackData.info.sampleRate < 2 ** 16 ? trackData.info.sampleRate : 0),
        // Sample rate (upper)
        u16(0),
        // Sample rate (lower)
        isPcmCodec ? [
          u32(1),
          // Samples per packet (must be 1 for uncompressed formats)
          u32(sampleSizeInBits / 8),
          // Bytes per packet
          u32(trackData.info.numberOfChannels * sampleSizeInBits / 8)
          // Bytes per frame
        ] : [
          u32(0),
          // Samples per packet (don't bother, still works with 0)
          u32(0),
          // Bytes per packet (variable)
          u32(0)
          // Bytes per frame (variable)
        ],
        u32(2)
        // Bytes per sample (constant in FFmpeg)
      ];
    } else if (version === 2) {
      let formatSpecificFlags = 0;
      if (isPcmCodec) {
        const { dataType, littleEndian } = parsePcmCodec(trackData.track.source._codec);
        if (dataType !== "ulaw" && dataType !== "alaw") {
          compressionType = "lpcm";
          configurationBox = null;
          formatSpecificFlags = (dataType === "float" ? 1 : 0) | (littleEndian ? 0 : 2) | (dataType === "signed" ? 4 : 0) | 8;
        }
      }
      contents = [
        Array(6).fill(0),
        // Reserved
        u16(1),
        // Data reference index
        u16(version),
        // Version
        u16(0),
        // Revision level
        u32(0),
        // Vendor
        u16(3),
        // Always 3
        u16(16),
        // Always 16
        i16(-2),
        // Always -2
        u16(0),
        // Always 0
        u32(65536),
        // Always 65536
        u32(72),
        // Size of struct only
        f64(trackData.info.sampleRate),
        // Sample rate
        u32(trackData.info.numberOfChannels),
        // Number of channels
        u32(2130706432),
        // Always 0x7f000000
        isPcmCodec ? [
          u32(sampleSizeInBits),
          // Constant bits per channel
          u32(formatSpecificFlags),
          // Format-specific flags
          u32(trackData.info.numberOfChannels * sampleSizeInBits / 8),
          // Constant bytes per audio packet
          u32(1)
          // Constant LPCM frames per audio packet
        ] : [
          u32(0),
          // Constant bits per channel (variable)
          u32(0),
          // Format-specific flags
          u32(0),
          // Constant bytes per audio packet (variable)
          u32(0)
          // Constant LPCM frames per audio packet (variable)
        ]
      ];
    } else {
      assertNever(version);
      assert(false);
    }
    return box(compressionType, contents, [
      // For ipcm and fpcm, sample rates that don't fit into the sample entry go into their own box
      (compressionType === "ipcm" || compressionType === "fpcm") && trackData.info.sampleRate >= 2 ** 16 ? srat(trackData) : null,
      configurationBox,
      btrt(trackData)
    ]);
  };
  var srat = (trackData) => fullBox("srat", 0, 0, [
    u32(trackData.info.sampleRate)
    // Sampling rate
  ]);
  var esds = (trackData) => {
    let objectTypeIndication;
    switch (trackData.track.source._codec) {
      case "aac":
        {
          objectTypeIndication = 64;
        }
        ;
        break;
      case "mp3":
        {
          objectTypeIndication = 107;
        }
        ;
        break;
      case "vorbis":
        {
          objectTypeIndication = 221;
        }
        ;
        break;
      default:
        throw new Error(`Unhandled audio codec: ${trackData.track.source._codec}`);
    }
    let bytes2 = [
      ...u8(objectTypeIndication),
      // Object type indication
      ...u8(21),
      // stream type(6bits)=5 audio, flags(2bits)=1
      ...u24(0),
      // 24bit buffer size
      ...u32(trackData.maxBitrate),
      // max bitrate
      ...u32(trackData.avgBitrate)
      // avg bitrate
    ];
    if (trackData.info.decoderConfig.description) {
      const description = toUint8Array(trackData.info.decoderConfig.description);
      bytes2 = [
        ...bytes2,
        ...u8(5),
        // TAG(5) = DecoderSpecificInfo
        ...variableUnsignedInt(description.byteLength),
        ...description
      ];
    }
    bytes2 = [
      ...u16(1),
      // ES_ID = 1
      ...u8(0),
      // flags etc = 0
      ...u8(4),
      // TAG(4) = ES Descriptor
      ...variableUnsignedInt(bytes2.length),
      ...bytes2,
      ...u8(6),
      // TAG(6)
      ...u8(1),
      // length
      ...u8(2)
      // data
    ];
    bytes2 = [
      ...u8(3),
      // TAG(3) = Object Descriptor
      ...variableUnsignedInt(bytes2.length),
      ...bytes2
    ];
    return fullBox("esds", 0, 0, bytes2);
  };
  var wave = (trackData) => {
    return box("wave", void 0, [
      frma(trackData),
      trackData.track.source._codec === "ac3" ? dac3(trackData) : trackData.track.source._codec === "eac3" ? dec3(trackData) : enda(trackData),
      box("\0\0\0\0")
      // NULL tag at the end
    ]);
  };
  var frma = (trackData) => {
    return box("frma", [
      ascii(audioCodecToBoxName(trackData.track.source._codec, trackData.info.decoderConfig.codec, trackData.muxer.isQuickTime))
    ]);
  };
  var enda = (trackData) => {
    const { littleEndian } = parsePcmCodec(trackData.track.source._codec);
    return box("enda", [
      u16(+littleEndian)
    ]);
  };
  var dOps = (trackData) => {
    let outputChannelCount = trackData.info.numberOfChannels;
    let preSkip = 312;
    let inputSampleRate = trackData.info.sampleRate;
    let outputGain = 0;
    let channelMappingFamily = 0;
    let channelMappingTable = new Uint8Array(0);
    const description = trackData.info.decoderConfig?.description;
    if (description) {
      assert(description.byteLength >= 18);
      const bytes2 = toUint8Array(description);
      const header = parseOpusIdentificationHeader(bytes2);
      outputChannelCount = header.outputChannelCount;
      preSkip = header.preSkip;
      inputSampleRate = header.inputSampleRate;
      outputGain = header.outputGain;
      channelMappingFamily = header.channelMappingFamily;
      if (header.channelMappingTable) {
        channelMappingTable = header.channelMappingTable;
      }
    }
    return box("dOps", [
      u8(0),
      // Version
      u8(outputChannelCount),
      // OutputChannelCount
      u16(preSkip),
      // PreSkip
      u32(inputSampleRate),
      // InputSampleRate
      i16(outputGain),
      // OutputGain
      u8(channelMappingFamily),
      // ChannelMappingFamily
      ...channelMappingTable
    ]);
  };
  var dfLa = (trackData) => {
    const description = trackData.info.decoderConfig?.description;
    assert(description);
    const bytes2 = toUint8Array(description);
    return fullBox("dfLa", 0, 0, [
      ...bytes2.subarray(4)
    ]);
  };
  var pcmC = (trackData) => {
    const { littleEndian, sampleSize } = parsePcmCodec(trackData.track.source._codec);
    const formatFlags = +littleEndian;
    return fullBox("pcmC", 0, 0, [
      u8(formatFlags),
      u8(8 * sampleSize)
    ]);
  };
  var dac3 = (trackData) => {
    assert(trackData.info.primingPacket);
    const frameInfo = parseAc3SyncFrame(trackData.info.primingPacket.data);
    if (!frameInfo) {
      throw new Error("Couldn't extract AC-3 frame info from the audio packet. Ensure the packets contain valid AC-3 sync frames (as specified in ETSI TS 102 366).");
    }
    const bytes2 = new Uint8Array(3);
    const bitstream = new Bitstream(bytes2);
    bitstream.writeBits(2, frameInfo.fscod);
    bitstream.writeBits(5, frameInfo.bsid);
    bitstream.writeBits(3, frameInfo.bsmod);
    bitstream.writeBits(3, frameInfo.acmod);
    bitstream.writeBits(1, frameInfo.lfeon);
    bitstream.writeBits(5, frameInfo.bitRateCode);
    bitstream.writeBits(5, 0);
    return box("dac3", [...bytes2]);
  };
  var dec3 = (trackData) => {
    assert(trackData.info.primingPacket);
    const frameInfo = parseEac3SyncFrame(trackData.info.primingPacket.data);
    if (!frameInfo) {
      throw new Error("Couldn't extract E-AC-3 frame info from the audio packet. Ensure the packets contain valid E-AC-3 sync frames (as specified in ETSI TS 102 366).");
    }
    let totalBits = 16;
    for (const sub of frameInfo.substreams) {
      totalBits += 23;
      if (sub.numDepSub > 0) {
        totalBits += 9;
      } else {
        totalBits += 1;
      }
    }
    const size = Math.ceil(totalBits / 8);
    const bytes2 = new Uint8Array(size);
    const bitstream = new Bitstream(bytes2);
    bitstream.writeBits(13, frameInfo.dataRate);
    bitstream.writeBits(3, frameInfo.substreams.length - 1);
    for (const sub of frameInfo.substreams) {
      bitstream.writeBits(2, sub.fscod);
      bitstream.writeBits(5, sub.bsid);
      bitstream.writeBits(1, 0);
      bitstream.writeBits(1, 0);
      bitstream.writeBits(3, sub.bsmod);
      bitstream.writeBits(3, sub.acmod);
      bitstream.writeBits(1, sub.lfeon);
      bitstream.writeBits(3, 0);
      bitstream.writeBits(4, sub.numDepSub);
      if (sub.numDepSub > 0) {
        bitstream.writeBits(9, sub.chanLoc);
      } else {
        bitstream.writeBits(1, 0);
      }
    }
    return box("dec3", [...bytes2]);
  };
  var ddts = (trackData) => {
    assert(trackData.info.primingPacket);
    const frameInfo = parseDtsFrame(trackData.info.primingPacket.data);
    if (!frameInfo) {
      throw new Error("Couldn't extract DTS frame info from the audio packet. Ensure the packets contain valid DTS frames as specified in ETSI TS 102 114.");
    }
    return box("ddts", [...buildDtsSpecificBox(frameInfo)]);
  };
  var dmlp = (trackData) => {
    assert(trackData.info.primingPacket);
    const data = trackData.info.primingPacket.data;
    if (determineAudioPacketType("truehd", data) !== "key") {
      throw new Error("Couldn't extract TrueHD stream info from the audio packet. Ensure the first packet is an access unit carrying a major sync.");
    }
    const view2 = toDataView(data);
    const formatInfo = view2.getUint32(8);
    const peakDataRate = view2.getUint16(18) & 32767;
    return box("dmlp", [
      u32(formatInfo),
      // Format info
      u16(peakDataRate << 1),
      // Peak data rate (15 bits) + reserved (1 bit)
      u32(0)
      // Reserved
    ]);
  };
  var subtitleSampleDescription = (compressionType, trackData) => box(compressionType, [
    Array(6).fill(0),
    // Reserved
    u16(1)
    // Data reference index
  ], [
    SUBTITLE_CODEC_TO_CONFIGURATION_BOX[trackData.track.source._codec](trackData),
    btrt(trackData)
  ]);
  var vttC = (trackData) => box("vttC", [
    ...textEncoder.encode(trackData.info.config.description)
  ]);
  var stts = (trackData) => {
    return fullBox("stts", 0, 0, [
      u32(trackData.timeToSampleTable.length),
      // Number of entries
      trackData.timeToSampleTable.map((x) => [
        u32(x.sampleCount),
        // Sample count
        u32(x.sampleDelta)
        // Sample duration
      ])
    ]);
  };
  var stss = (trackData) => {
    if (trackData.samples.every((x) => x.type === "key"))
      return null;
    const keySamples = [...trackData.samples.entries()].filter(([, sample]) => sample.type === "key");
    return fullBox("stss", 0, 0, [
      u32(keySamples.length),
      // Number of entries
      keySamples.map(([index]) => u32(index + 1))
      // Sync sample table
    ]);
  };
  var stsc = (trackData) => {
    return fullBox("stsc", 0, 0, [
      u32(trackData.compactlyCodedChunkTable.length),
      // Number of entries
      trackData.compactlyCodedChunkTable.map((x) => [
        u32(x.firstChunk),
        // First chunk
        u32(x.samplesPerChunk),
        // Samples per chunk
        u32(1)
        // Sample description index
      ])
    ]);
  };
  var stsz = (trackData) => {
    if (trackData.type === "audio" && trackData.info.requiresPcmTransformation) {
      const { sampleSize } = parsePcmCodec(trackData.track.source._codec);
      return fullBox("stsz", 0, 0, [
        u32(sampleSize * trackData.info.numberOfChannels),
        // Sample size
        u32(trackData.samples.reduce((acc, x) => acc + intoTimescale(x.duration, trackData.timescale), 0))
      ]);
    }
    return fullBox("stsz", 0, 0, [
      u32(0),
      // Sample size (0 means non-constant size)
      u32(trackData.samples.length),
      // Number of entries
      trackData.samples.map((x) => u32(x.size))
      // Sample size table
    ]);
  };
  var stco = (trackData) => {
    if (trackData.finalizedChunks.length > 0 && last(trackData.finalizedChunks).offset >= 2 ** 32) {
      return fullBox("co64", 0, 0, [
        u32(trackData.finalizedChunks.length),
        // Number of entries
        trackData.finalizedChunks.map((x) => u64(x.offset))
        // Chunk offset table
      ]);
    }
    return fullBox("stco", 0, 0, [
      u32(trackData.finalizedChunks.length),
      // Number of entries
      trackData.finalizedChunks.map((x) => u32(x.offset))
      // Chunk offset table
    ]);
  };
  var ctts = (trackData) => {
    return fullBox("ctts", 1, 0, [
      u32(trackData.compositionTimeOffsetTable.length),
      // Number of entries
      trackData.compositionTimeOffsetTable.map((x) => [
        u32(x.sampleCount),
        // Sample count
        i32(x.sampleCompositionTimeOffset)
        // Sample offset
      ])
    ]);
  };
  var cslg = (trackData) => {
    assert(trackData.compositionTimeOffsetTable.length > 0);
    if (trackData.samples.length === 0) {
      return null;
    }
    let leastDecodeToDisplayDelta = Infinity;
    let greatestDecodeToDisplayDelta = -Infinity;
    let compositionStartTime = Infinity;
    let compositionEndTime = -Infinity;
    for (let i = 0; i < trackData.compositionTimeOffsetTable.length; i++) {
      const entry = trackData.compositionTimeOffsetTable[i];
      leastDecodeToDisplayDelta = Math.min(leastDecodeToDisplayDelta, entry.sampleCompositionTimeOffset);
      greatestDecodeToDisplayDelta = Math.max(greatestDecodeToDisplayDelta, entry.sampleCompositionTimeOffset);
    }
    for (let i = 0; i < trackData.samples.length; i++) {
      const sample = trackData.samples[i];
      compositionStartTime = Math.min(compositionStartTime, intoTimescale(sample.timestamp, trackData.timescale));
      compositionEndTime = Math.max(compositionEndTime, intoTimescale(sample.timestamp + sample.duration, trackData.timescale));
    }
    const compositionToDtsShift = Math.max(-leastDecodeToDisplayDelta, 0);
    if (compositionEndTime >= 2 ** 31) {
      return null;
    }
    return fullBox("cslg", 0, 0, [
      i32(compositionToDtsShift),
      // Composition to DTS shift
      i32(leastDecodeToDisplayDelta),
      // Least decode to display delta
      i32(greatestDecodeToDisplayDelta),
      // Greatest decode to display delta
      i32(compositionStartTime),
      // Composition start time
      i32(compositionEndTime)
      // Composition end time
    ]);
  };
  var sgpdAndSbgp = (samples, inTrackFragment) => {
    const entries = [];
    for (const sample of samples) {
      if (entries.length === 0) {
        entries.push({
          sampleCount: 1,
          prerollSamples: sample.prerollSamples
        });
      } else {
        const lastEntry = entries[entries.length - 1];
        if (lastEntry.prerollSamples === sample.prerollSamples) {
          lastEntry.sampleCount++;
        } else {
          entries.push({
            sampleCount: 1,
            prerollSamples: sample.prerollSamples
          });
        }
      }
    }
    const rollEntries = entries.filter((x) => x.prerollSamples !== 0);
    if (rollEntries.length === 0) {
      return [];
    }
    let nextGroupIndex = inTrackFragment ? 65537 : 1;
    return [
      fullBox("sgpd", 1, 0, [
        ascii("roll"),
        // Grouping type
        u32(2),
        // Default length
        u32(rollEntries.length),
        // Entry count
        ...rollEntries.map((x) => i16(x.prerollSamples))
      ]),
      fullBox("sbgp", 0, 0, [
        ascii("roll"),
        // Grouping type
        u32(entries.length),
        // Entry count
        ...entries.map((x) => [
          u32(x.sampleCount),
          // Sample count
          u32(x.prerollSamples !== 0 ? nextGroupIndex++ : 0)
          // Samples with no preroll belong to no group
        ])
      ])
    ];
  };
  var mvex = (trackDatas) => {
    return box("mvex", void 0, trackDatas.map(trex));
  };
  var trex = (trackData) => {
    return fullBox("trex", 0, 0, [
      u32(trackData.track.id),
      // Track ID
      u32(1),
      // Default sample description index
      u32(0),
      // Default sample duration
      u32(0),
      // Default sample size
      u32(0)
      // Default sample flags
    ]);
  };
  var moof = (sequenceNumber, trackDatas) => {
    return box("moof", void 0, [
      mfhd(sequenceNumber),
      ...trackDatas.map(traf)
    ]);
  };
  var mfhd = (sequenceNumber) => {
    return fullBox("mfhd", 0, 0, [
      u32(sequenceNumber)
      // Sequence number
    ]);
  };
  var fragmentSampleFlags = (sample) => {
    let byte1 = 0;
    let byte2 = 0;
    const byte3 = 0;
    const byte4 = 0;
    const sampleIsDifferenceSample = sample.type === "delta";
    byte2 |= +sampleIsDifferenceSample;
    if (sampleIsDifferenceSample) {
      byte1 |= 1;
    } else {
      byte1 |= 2;
    }
    return byte1 << 24 | byte2 << 16 | byte3 << 8 | byte4;
  };
  var traf = (trackData) => {
    return box("traf", void 0, [
      tfhd(trackData),
      tfdt(trackData),
      trun(trackData),
      ...sgpdAndSbgp(trackData.currentChunk.samples, true)
    ]);
  };
  var tfhd = (trackData) => {
    assert(trackData.currentChunk);
    let tfFlags = 0;
    tfFlags |= 8;
    tfFlags |= 16;
    tfFlags |= 32;
    tfFlags |= 131072;
    const referenceSample = trackData.currentChunk.samples[1] ?? trackData.currentChunk.samples[0];
    const referenceSampleInfo = {
      duration: referenceSample.timescaleUnitsToNextSample,
      size: referenceSample.size,
      flags: fragmentSampleFlags(referenceSample)
    };
    return fullBox("tfhd", 0, tfFlags, [
      u32(trackData.track.id),
      // Track ID
      u32(referenceSampleInfo.duration),
      // Default sample duration
      u32(referenceSampleInfo.size),
      // Default sample size
      u32(referenceSampleInfo.flags)
      // Default sample flags
    ]);
  };
  var tfdt = (trackData) => {
    assert(trackData.currentChunk);
    return fullBox("tfdt", 1, 0, [
      // Base Media Decode Time
      u64(intoTimescale(trackData.currentChunk.samples[0].decodeTimestamp, trackData.timescale))
    ]);
  };
  var trun = (trackData) => {
    assert(trackData.currentChunk);
    const dataOffset = trackData.currentChunk.offset - trackData.currentChunk.moofOffset || 0;
    assert(isI32(dataOffset));
    const allSampleDurations = trackData.currentChunk.samples.map((x) => x.timescaleUnitsToNextSample);
    const allSampleSizes = trackData.currentChunk.samples.map((x) => x.size);
    const allSampleFlags = trackData.currentChunk.samples.map(fragmentSampleFlags);
    const allSampleCompositionTimeOffsets = trackData.currentChunk.samples.map((x) => intoTimescale(x.timestamp - x.decodeTimestamp, trackData.timescale));
    const uniqueSampleDurations = new Set(allSampleDurations);
    const uniqueSampleSizes = new Set(allSampleSizes);
    const uniqueSampleFlags = new Set(allSampleFlags);
    const uniqueSampleCompositionTimeOffsets = new Set(allSampleCompositionTimeOffsets);
    const firstSampleFlagsPresent = uniqueSampleFlags.size === 2 && allSampleFlags.lastIndexOf(allSampleFlags[0]) === 0;
    const sampleDurationPresent = uniqueSampleDurations.size > 1;
    const sampleSizePresent = uniqueSampleSizes.size > 1;
    const sampleFlagsPresent = !firstSampleFlagsPresent && uniqueSampleFlags.size > 1;
    const sampleCompositionTimeOffsetsPresent = uniqueSampleCompositionTimeOffsets.size > 1 || [...uniqueSampleCompositionTimeOffsets].some((x) => x !== 0);
    let flags = 0;
    flags |= 1;
    flags |= 4 * +firstSampleFlagsPresent;
    flags |= 256 * +sampleDurationPresent;
    flags |= 512 * +sampleSizePresent;
    flags |= 1024 * +sampleFlagsPresent;
    flags |= 2048 * +sampleCompositionTimeOffsetsPresent;
    return fullBox("trun", 1, flags, [
      u32(trackData.currentChunk.samples.length),
      // Sample count
      i32(dataOffset),
      // Data offset
      firstSampleFlagsPresent ? u32(allSampleFlags[0]) : [],
      trackData.currentChunk.samples.map((_, i) => [
        sampleDurationPresent ? u32(allSampleDurations[i]) : [],
        // Sample duration
        sampleSizePresent ? u32(allSampleSizes[i]) : [],
        // Sample size
        sampleFlagsPresent ? u32(allSampleFlags[i]) : [],
        // Sample flags
        // Sample composition time offsets
        sampleCompositionTimeOffsetsPresent ? i32(allSampleCompositionTimeOffsets[i]) : []
      ])
    ]);
  };
  var mfra = (trackDatas) => {
    return box("mfra", void 0, [
      ...trackDatas.map(tfra),
      mfro()
    ]);
  };
  var tfra = (trackData) => {
    const version = 1;
    return fullBox("tfra", version, 0, [
      u32(trackData.track.id),
      // Track ID
      u32(63),
      // This specifies that traf number, trun number and sample number are 32-bit ints
      u32(trackData.tfraEntries.length),
      // Number of entries
      trackData.tfraEntries.map((entry) => [
        u64(intoTimescale(entry.timestamp, trackData.timescale)),
        // Time (in presentation time)
        u64(entry.moofOffset),
        // moof offset
        u32(entry.trafIndex + 1),
        // traf number
        u32(1),
        // trun number
        u32(entry.sampleIndex + 1)
        // Sample number
      ])
    ]);
  };
  var mfro = () => {
    return fullBox("mfro", 0, 0, [
      // This value needs to be overwritten manually from the outside, where the actual size of the enclosing mfra box
      // is known
      u32(0)
      // Size
    ]);
  };
  var vtte = () => box("vtte");
  var vttc = (payload, timestamp, identifier, settings, sourceId) => box("vttc", void 0, [
    sourceId !== null ? box("vsid", [i32(sourceId)]) : null,
    identifier !== null ? box("iden", [...textEncoder.encode(identifier)]) : null,
    timestamp !== null ? box("ctim", [...textEncoder.encode(formatSubtitleTimestamp(timestamp))]) : null,
    settings !== null ? box("sttg", [...textEncoder.encode(settings)]) : null,
    box("payl", [...textEncoder.encode(payload)])
  ]);
  var vtta = (notes) => box("vtta", [...textEncoder.encode(notes)]);
  var udta = (muxer) => {
    const boxes = [];
    const metadataFormat = muxer.format._options.metadataFormat ?? "auto";
    const metadataTags = muxer.output._metadataTags;
    if (metadataFormat === "mdir" || metadataFormat === "auto" && !muxer.isQuickTime) {
      const metaBox = metaMdir(metadataTags);
      if (metaBox)
        boxes.push(metaBox);
    } else if (metadataFormat === "mdta") {
      const metaBox = metaMdta(metadataTags);
      if (metaBox)
        boxes.push(metaBox);
    } else if (metadataFormat === "udta" || metadataFormat === "auto" && muxer.isQuickTime) {
      addQuickTimeMetadataTagBoxes(boxes, muxer.output._metadataTags);
    }
    if (boxes.length === 0) {
      return null;
    }
    return box("udta", void 0, boxes);
  };
  var addQuickTimeMetadataTagBoxes = (boxes, tags) => {
    for (const { key: key2, value } of keyValueIterator(tags)) {
      switch (key2) {
        case "title":
          {
            boxes.push(metadataTagStringBoxShort("©nam", value));
          }
          ;
          break;
        case "description":
          {
            boxes.push(metadataTagStringBoxShort("©des", value));
          }
          ;
          break;
        case "artist":
          {
            boxes.push(metadataTagStringBoxShort("©ART", value));
          }
          ;
          break;
        case "album":
          {
            boxes.push(metadataTagStringBoxShort("©alb", value));
          }
          ;
          break;
        case "albumArtist":
          {
            boxes.push(metadataTagStringBoxShort("albr", value));
          }
          ;
          break;
        case "genre":
          {
            boxes.push(metadataTagStringBoxShort("©gen", value));
          }
          ;
          break;
        case "date":
          {
            boxes.push(metadataTagStringBoxShort("©day", value.toISOString().slice(0, 10)));
          }
          ;
          break;
        case "comment":
          {
            boxes.push(metadataTagStringBoxShort("©cmt", value));
          }
          ;
          break;
        case "lyrics":
          {
            boxes.push(metadataTagStringBoxShort("©lyr", value));
          }
          ;
          break;
        case "raw":
          {
          }
          ;
          break;
        case "creationTime":
          {
          }
          ;
          break;
        case "discNumber":
        case "discsTotal":
        case "trackNumber":
        case "tracksTotal":
        case "beatsPerMinute":
        case "images":
          {
          }
          ;
          break;
        default:
          assertNever(key2);
      }
    }
    if (tags.raw) {
      for (const key2 in tags.raw) {
        const value = tags.raw[key2];
        if (value == null || key2.length !== 4 || boxes.some((x) => x.type === key2)) {
          continue;
        }
        if (typeof value === "string") {
          boxes.push(metadataTagStringBoxShort(key2, value));
        } else if (value instanceof Uint8Array) {
          boxes.push(box(key2, Array.from(value)));
        }
      }
    }
  };
  var metadataTagStringBoxShort = (name, value) => {
    const encoded = textEncoder.encode(value);
    return box(name, [
      u16(encoded.length),
      u16(getLanguageCodeInt("und")),
      Array.from(encoded)
    ]);
  };
  var DATA_BOX_MIME_TYPE_MAP = {
    "image/jpeg": 13,
    "image/png": 14,
    "image/bmp": 27
  };
  var ILST_UNSAFE_RAW_KEYS = /* @__PURE__ */ new Set(["HMMT", "loci", "chpl"]);
  var generateMetadataPairs = (tags, isMdta) => {
    const pairs = [];
    for (const { key: key2, value } of keyValueIterator(tags)) {
      switch (key2) {
        case "title":
          {
            pairs.push({ key: isMdta ? "title" : "©nam", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "description":
          {
            pairs.push({ key: isMdta ? "description" : "©des", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "artist":
          {
            pairs.push({ key: isMdta ? "artist" : "©ART", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "album":
          {
            pairs.push({ key: isMdta ? "album" : "©alb", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "albumArtist":
          {
            pairs.push({ key: isMdta ? "album_artist" : "aART", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "comment":
          {
            pairs.push({ key: isMdta ? "comment" : "©cmt", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "genre":
          {
            pairs.push({ key: isMdta ? "genre" : "©gen", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "beatsPerMinute":
          {
            if (!isMdta) {
              pairs.push({ key: "tmpo", value: box("data", [
                u32(21),
                // Type indicator
                u32(0),
                // Locale indicator
                u16(value)
              ]) });
            }
          }
          ;
          break;
        case "lyrics":
          {
            pairs.push({ key: isMdta ? "lyrics" : "©lyr", value: dataStringBoxLong(value) });
          }
          ;
          break;
        case "date":
          {
            pairs.push({
              key: isMdta ? "date" : "©day",
              value: dataStringBoxLong(value.toISOString().slice(0, 10))
            });
          }
          ;
          break;
        case "images":
          {
            for (const image of value) {
              if (image.kind !== "coverFront") {
                continue;
              }
              pairs.push({ key: "covr", value: box("data", [
                u32(DATA_BOX_MIME_TYPE_MAP[image.mimeType] ?? 0),
                // Type indicator
                u32(0),
                // Locale indicator
                Array.from(image.data)
                // Kinda slow, hopefully temp
              ]) });
            }
          }
          ;
          break;
        case "trackNumber":
          {
            if (isMdta) {
              const string = tags.tracksTotal !== void 0 ? `${value}/${tags.tracksTotal}` : value.toString();
              pairs.push({ key: "track", value: dataStringBoxLong(string) });
            } else {
              pairs.push({ key: "trkn", value: box("data", [
                u32(0),
                // 8 bytes empty
                u32(0),
                u16(0),
                // Empty
                u16(value),
                u16(tags.tracksTotal ?? 0),
                u16(0)
                // Empty
              ]) });
            }
          }
          ;
          break;
        case "discNumber":
          {
            if (!isMdta) {
              pairs.push({ key: "disk", value: box("data", [
                u32(0),
                // 8 bytes empty
                u32(0),
                u16(0),
                // Empty
                u16(value),
                u16(tags.discsTotal ?? 0),
                u16(0)
                // Empty
              ]) });
            }
          }
          ;
          break;
        case "tracksTotal":
        case "discsTotal":
          {
          }
          ;
          break;
        case "raw":
          {
          }
          ;
          break;
        case "creationTime":
          {
          }
          ;
          break;
        default:
          assertNever(key2);
      }
    }
    if (tags.raw) {
      for (const key2 in tags.raw) {
        const value = tags.raw[key2];
        if (value == null || !isMdta && (key2.length !== 4 || ILST_UNSAFE_RAW_KEYS.has(key2)) || pairs.some((x) => x.key === key2)) {
          continue;
        }
        if (typeof value === "string") {
          pairs.push({ key: key2, value: dataStringBoxLong(value) });
        } else if (value instanceof Uint8Array) {
          pairs.push({ key: key2, value: box("data", [
            u32(0),
            // Type indicator
            u32(0),
            // Locale indicator
            Array.from(value)
          ]) });
        } else if (value instanceof RichImageData) {
          pairs.push({ key: key2, value: box("data", [
            u32(DATA_BOX_MIME_TYPE_MAP[value.mimeType] ?? 0),
            // Type indicator
            u32(0),
            // Locale indicator
            Array.from(value.data)
            // Kinda slow, hopefully temp
          ]) });
        }
      }
    }
    return pairs;
  };
  var metaMdir = (tags) => {
    const pairs = generateMetadataPairs(tags, false);
    if (pairs.length === 0) {
      return null;
    }
    return fullBox("meta", 0, 0, void 0, [
      hdlr(false, "mdir", "", "appl"),
      // mdir handler
      box("ilst", void 0, pairs.map((pair) => box(pair.key, void 0, [pair.value])))
      // Item list without keys box
    ]);
  };
  var metaMdta = (tags) => {
    const pairs = generateMetadataPairs(tags, true);
    if (pairs.length === 0) {
      return null;
    }
    return box("meta", void 0, [
      hdlr(false, "mdta", ""),
      // mdta handler
      fullBox("keys", 0, 0, [
        u32(pairs.length)
      ], pairs.map((pair) => box("mdta", [
        ...textEncoder.encode(pair.key)
      ]))),
      box("ilst", void 0, pairs.map((pair, i) => {
        const boxName = String.fromCharCode(...u32(i + 1));
        return box(boxName, void 0, [pair.value]);
      }))
    ]);
  };
  var dataStringBoxLong = (value) => {
    return box("data", [
      u32(1),
      // Type indicator (UTF-8)
      u32(0),
      // Locale indicator
      ...textEncoder.encode(value)
    ]);
  };
  var videoCodecToBoxName = (codec, fullCodecString) => {
    switch (codec) {
      case "avc":
        return fullCodecString.startsWith("avc3") ? "avc3" : "avc1";
      // Always hvc1, even for hev1 codec strings, since Apple's players refuse to play hev1
      case "hevc":
        return "hvc1";
      case "vp8":
        return "vp08";
      case "vp9":
        return "vp09";
      case "av1":
        return "av01";
      case "prores":
        return fullCodecString;
    }
  };
  var VIDEO_CODEC_TO_CONFIGURATION_BOX = {
    avc: avcC,
    hevc: hvcC,
    vp8: vpcC,
    vp9: vpcC,
    av1: av1C,
    prores: null
  };
  var audioCodecToBoxName = (codec, fullCodecString, isQuickTime) => {
    switch (codec) {
      case "aac":
        return "mp4a";
      case "mp3":
        return isQuickTime ? ".mp3" : "mp4a";
      case "opus":
        return "Opus";
      case "vorbis":
        return "mp4a";
      case "flac":
        return "fLaC";
      case "ulaw":
        return "ulaw";
      case "alaw":
        return "alaw";
      case "pcm-u8":
        return "raw ";
      case "pcm-s8":
        return "sowt";
      case "ac3":
        return "ac-3";
      case "eac3":
        return "ec-3";
      case "dts":
        return fullCodecString;
      case "truehd":
        return "mlpa";
    }
    if (isQuickTime) {
      switch (codec) {
        case "pcm-s16":
          return "sowt";
        case "pcm-s16be":
          return "twos";
        case "pcm-s24":
          return "in24";
        case "pcm-s24be":
          return "in24";
        case "pcm-s32":
          return "in32";
        case "pcm-s32be":
          return "in32";
        case "pcm-f32":
          return "fl32";
        case "pcm-f32be":
          return "fl32";
        case "pcm-f64":
          return "fl64";
        case "pcm-f64be":
          return "fl64";
      }
    } else {
      switch (codec) {
        case "pcm-s16":
          return "ipcm";
        case "pcm-s16be":
          return "ipcm";
        case "pcm-s24":
          return "ipcm";
        case "pcm-s24be":
          return "ipcm";
        case "pcm-s32":
          return "ipcm";
        case "pcm-s32be":
          return "ipcm";
        case "pcm-f32":
          return "fpcm";
        case "pcm-f32be":
          return "fpcm";
        case "pcm-f64":
          return "fpcm";
        case "pcm-f64be":
          return "fpcm";
      }
    }
  };
  var audioCodecToConfigurationBox = (codec, isQuickTime) => {
    switch (codec) {
      case "aac":
        return esds;
      case "mp3":
        return isQuickTime ? null : esds;
      case "opus":
        return dOps;
      case "vorbis":
        return esds;
      case "flac":
        return dfLa;
      case "ac3":
        return isQuickTime ? wave : dac3;
      case "eac3":
        return isQuickTime ? wave : dec3;
      case "dts":
        return ddts;
      case "truehd":
        return dmlp;
    }
    if (isQuickTime) {
      switch (codec) {
        case "pcm-s24":
          return wave;
        case "pcm-s24be":
          return wave;
        case "pcm-s32":
          return wave;
        case "pcm-s32be":
          return wave;
        case "pcm-f32":
          return wave;
        case "pcm-f32be":
          return wave;
        case "pcm-f64":
          return wave;
        case "pcm-f64be":
          return wave;
      }
    } else {
      switch (codec) {
        case "pcm-s16":
          return pcmC;
        case "pcm-s16be":
          return pcmC;
        case "pcm-s24":
          return pcmC;
        case "pcm-s24be":
          return pcmC;
        case "pcm-s32":
          return pcmC;
        case "pcm-s32be":
          return pcmC;
        case "pcm-f32":
          return pcmC;
        case "pcm-f32be":
          return pcmC;
        case "pcm-f64":
          return pcmC;
        case "pcm-f64be":
          return pcmC;
      }
    }
    return null;
  };
  var SUBTITLE_CODEC_TO_BOX_NAME = {
    webvtt: "wvtt"
  };
  var SUBTITLE_CODEC_TO_CONFIGURATION_BOX = {
    webvtt: vttC
  };
  var getLanguageCodeInt = (code) => {
    assert(code.length === 3);
    ;
    let language = 0;
    for (let i = 0; i < 3; i++) {
      language <<= 5;
      language += code.charCodeAt(i) - 96;
    }
    return language;
  };

  // ../../../node_modules/mediabunny/dist/modules/src/writer.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Writer = class {
    constructor(target, isMonotonic) {
      this.finalized = false;
      this.started = false;
      this.pos = 0;
      this.trackedWrites = null;
      this.trackedStart = -1;
      this.trackedEnd = -1;
      if (target._writerAcquired) {
        throw new Error("Can't have multiple Writers for the same Target.");
      }
      if (target._closed) {
        throw new Error("Can't create a Writer for a Target that has already been closed.");
      }
      this.target = target;
      target._setMonotonicity(isMonotonic);
      target._writerAcquired = true;
    }
    start() {
      assert(!this.started);
      this.target._start();
      this.started = true;
    }
    /** Writes the given data to the target, at the current position. */
    write(data) {
      assert(this.started && !this.finalized);
      this.maybeTrackWrites(data);
      this.target._write(data, this.pos);
      this.pos += data.byteLength;
    }
    /** Sets the current position for future writes to a new one. */
    seek(newPos) {
      this.pos = newPos;
    }
    /** Returns the current position. */
    getPos() {
      return this.pos;
    }
    /** Signals to the writer that it may be time to flush. */
    async flush() {
      assert(this.started && !this.finalized);
      return this.target._flush();
    }
    /** Called after muxing has finished. */
    async finalize() {
      assert(this.started && !this.finalized);
      await this.target._finalize();
      this.finalized = true;
    }
    maybeTrackWrites(data) {
      if (!this.trackedWrites) {
        return;
      }
      let pos = this.getPos();
      if (pos < this.trackedStart) {
        if (pos + data.byteLength <= this.trackedStart) {
          return;
        }
        data = data.subarray(this.trackedStart - pos);
        pos = this.trackedStart;
      }
      const neededSize = pos + data.byteLength - this.trackedStart;
      let newLength = this.trackedWrites.byteLength;
      while (newLength < neededSize) {
        newLength *= 2;
      }
      if (newLength !== this.trackedWrites.byteLength) {
        const copy = new Uint8Array(newLength);
        copy.set(this.trackedWrites, 0);
        this.trackedWrites = copy;
      }
      this.trackedWrites.set(data, pos - this.trackedStart);
      this.trackedEnd = Math.max(this.trackedEnd, pos + data.byteLength);
    }
    startTrackingWrites() {
      this.trackedWrites = new Uint8Array(2 ** 10);
      this.trackedStart = this.getPos();
      this.trackedEnd = this.trackedStart;
    }
    stopTrackingWrites() {
      if (!this.trackedWrites) {
        throw new Error("Internal error: Can't get tracked writes since nothing was tracked.");
      }
      const slice = this.trackedWrites.subarray(0, this.trackedEnd - this.trackedStart);
      const result = {
        data: slice,
        start: this.trackedStart,
        end: this.trackedEnd
      };
      this.trackedWrites = null;
      return result;
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/target.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var Target = class extends EventEmitter {
    constructor() {
      super(...arguments);
      this._writerAcquired = false;
      this._closed = false;
      this._monotonicity = null;
      this.onwrite = null;
    }
    /** @internal */
    _close() {
      this._closed = true;
      return this._release();
    }
    /** @internal */
    _setMonotonicity(monotonicity) {
      if (this._monotonicity !== false) {
        this._monotonicity = monotonicity;
      } else {
      }
    }
    /** @internal */
    _dispatchWrite(start, end) {
      this.onwrite?.(start, end);
      this._emit("write", { start, end });
    }
    /**
     * Returns a new {@link RangedTarget} that writes data to this target using the given offset.
     *
     * Useful for writing a file into a section of a larger file.
     */
    slice(offset) {
      if (!Number.isInteger(offset) || offset < 0) {
        throw new TypeError("offset must be a non-negative integer.");
      }
      return new RangedTarget(this, offset);
    }
  };
  var ARRAY_BUFFER_INITIAL_SIZE = 2 ** 16;
  var ARRAY_BUFFER_MAX_SIZE = 2 ** 32;
  var BufferTarget = class extends Target {
    /** Creates a new {@link BufferTarget}. The buffer holding the data will be created and managed internally. */
    constructor(options = {}) {
      super();
      this.buffer = null;
      this._maxPos = 0;
      if (!options || typeof options !== "object") {
        throw new TypeError("BufferTarget options, when provided, must be an object.");
      }
      if (options.onFinalize !== void 0 && typeof options.onFinalize !== "function") {
        throw new TypeError("options.onFinalize, when provided, must be a function.");
      }
      this._options = options;
      this._supportsResize = "resize" in new ArrayBuffer(0);
      if (this._supportsResize) {
        try {
          this._buffer = new ArrayBuffer(ARRAY_BUFFER_INITIAL_SIZE, { maxByteLength: ARRAY_BUFFER_MAX_SIZE });
        } catch {
          this._buffer = new ArrayBuffer(ARRAY_BUFFER_INITIAL_SIZE);
          this._supportsResize = false;
        }
      } else {
        this._buffer = new ArrayBuffer(ARRAY_BUFFER_INITIAL_SIZE);
      }
      this._bytes = new Uint8Array(this._buffer);
    }
    /** @internal */
    _ensureSize(size) {
      assert(this._buffer);
      assert(this._bytes);
      let newLength = this._buffer.byteLength;
      while (newLength < size)
        newLength *= 2;
      if (newLength === this._buffer.byteLength)
        return;
      if (newLength > ARRAY_BUFFER_MAX_SIZE) {
        throw new Error(`ArrayBuffer exceeded maximum size of ${ARRAY_BUFFER_MAX_SIZE} bytes. Please consider using another target.`);
      }
      if (this._supportsResize) {
        this._buffer.resize(newLength);
      } else {
        const newBuffer = new ArrayBuffer(newLength);
        const newBytes = new Uint8Array(newBuffer);
        newBytes.set(this._bytes, 0);
        this._buffer = newBuffer;
        this._bytes = newBytes;
      }
    }
    /** @internal */
    _start() {
    }
    /** @internal */
    _write(data, pos) {
      assert(this._bytes);
      this._ensureSize(pos + data.byteLength);
      this._bytes.set(data, pos);
      this._maxPos = Math.max(this._maxPos, pos + data.byteLength);
      this._dispatchWrite(pos, pos + data.byteLength);
    }
    /** @internal */
    async _flush() {
    }
    /** @internal */
    async _finalize() {
      assert(this._buffer);
      if ("transferToFixedLength" in this._buffer) {
        this.buffer = this._buffer.transferToFixedLength(this._maxPos);
      } else {
        this.buffer = this._buffer.slice(0, this._maxPos);
      }
      this._buffer = null;
      this._bytes = null;
      if (this._options.onFinalize) {
        await this._options.onFinalize(this.buffer);
      }
      this._emit("finalized");
    }
    /** @internal */
    async _release() {
    }
    /** @internal */
    _getSlice(start, end) {
      assert(this._bytes);
      return this._bytes.slice(start, end);
    }
  };
  var DEFAULT_CHUNK_SIZE = 2 ** 24;
  var MAX_CHUNKS_AT_ONCE = 2;
  var StreamTarget = class extends Target {
    /** Creates a new {@link StreamTarget} which writes to the specified `writable`. */
    constructor(writable, options = {}) {
      super();
      this._sections = [];
      this._lastWriteEnd = 0;
      this._lastFlushEnd = 0;
      this._streamWriter = null;
      this._writeError = null;
      this._chunks = [];
      if (!(writable instanceof WritableStream)) {
        throw new TypeError("StreamTarget requires a WritableStream instance.");
      }
      if (options != null && typeof options !== "object") {
        throw new TypeError("StreamTarget options, when provided, must be an object.");
      }
      if (options.chunked !== void 0 && typeof options.chunked !== "boolean") {
        throw new TypeError("options.chunked, when provided, must be a boolean.");
      }
      if (options.chunkSize !== void 0 && (!Number.isInteger(options.chunkSize) || options.chunkSize < 1024)) {
        throw new TypeError("options.chunkSize, when provided, must be an integer and not smaller than 1024.");
      }
      this._writable = writable;
      this._options = options;
      this._chunked = options.chunked ?? false;
      this._chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
    }
    /** @internal */
    _start() {
      this._streamWriter = this._writable.getWriter();
    }
    /** @internal */
    _write(data, pos) {
      if (pos > this._lastWriteEnd) {
        const paddingBytesNeeded = pos - this._lastWriteEnd;
        this._write(new Uint8Array(paddingBytesNeeded), this._lastWriteEnd);
      }
      this._sections.push({
        data: data.slice(),
        start: pos
      });
      this._lastWriteEnd = Math.max(this._lastWriteEnd, pos + data.byteLength);
      this._dispatchWrite(pos, pos + data.byteLength);
    }
    /** @internal */
    async _flush() {
      if (this._writeError !== null) {
        throw this._writeError;
      }
      assert(this._streamWriter);
      if (this._sections.length === 0) {
        return;
      }
      const chunks = [];
      const sorted = [...this._sections].sort((a, b) => a.start - b.start);
      chunks.push({
        start: sorted[0].start,
        size: sorted[0].data.byteLength
      });
      for (let i = 1; i < sorted.length; i++) {
        const lastChunk = chunks[chunks.length - 1];
        const section = sorted[i];
        if (section.start <= lastChunk.start + lastChunk.size) {
          lastChunk.size = Math.max(lastChunk.size, section.start + section.data.byteLength - lastChunk.start);
        } else {
          chunks.push({
            start: section.start,
            size: section.data.byteLength
          });
        }
      }
      for (const chunk of chunks) {
        chunk.data = new Uint8Array(chunk.size);
        for (const section of this._sections) {
          if (chunk.start <= section.start && section.start < chunk.start + chunk.size) {
            chunk.data.set(section.data, section.start - chunk.start);
          }
        }
        if (this._streamWriter.desiredSize !== null && this._streamWriter.desiredSize <= 0) {
          await this._streamWriter.ready;
        }
        if (this._chunked) {
          this._writeDataIntoChunks(chunk.data, chunk.start);
          this._tryToFlushChunks();
        } else {
          if (this._monotonicity === true && chunk.start !== this._lastFlushEnd) {
            throw new Error("Internal error: Monotonicity violation.");
          }
          void this._streamWriter.write({
            type: "write",
            data: chunk.data,
            position: chunk.start
          }).catch((error) => {
            this._writeError ??= error;
          });
          this._lastFlushEnd = chunk.start + chunk.data.byteLength;
        }
      }
      this._sections.length = 0;
    }
    /** @internal */
    _writeDataIntoChunks(data, position) {
      while (true) {
        let chunkIndex = this._chunks.findIndex((x) => x.start <= position && position < x.start + this._chunkSize);
        if (chunkIndex === -1)
          chunkIndex = this._createChunk(position);
        const chunk = this._chunks[chunkIndex];
        const relativePosition = position - chunk.start;
        const toWrite = data.subarray(0, Math.min(this._chunkSize - relativePosition, data.byteLength));
        chunk.data.set(toWrite, relativePosition);
        const section = {
          start: relativePosition,
          end: relativePosition + toWrite.byteLength
        };
        this._insertSectionIntoChunk(chunk, section);
        if (chunk.written[0].start === 0 && chunk.written[0].end === this._chunkSize) {
          chunk.shouldFlush = true;
        }
        if (this._chunks.length > MAX_CHUNKS_AT_ONCE) {
          for (let i = 0; i < this._chunks.length - 1; i++) {
            this._chunks[i].shouldFlush = true;
          }
          this._tryToFlushChunks();
        }
        if (toWrite.byteLength === data.byteLength) {
          break;
        }
        data = data.subarray(toWrite.byteLength);
        position += toWrite.byteLength;
      }
    }
    /** @internal */
    _insertSectionIntoChunk(chunk, section) {
      let low = 0;
      let high = chunk.written.length - 1;
      let index = -1;
      while (low <= high) {
        const mid = Math.floor(low + (high - low + 1) / 2);
        if (chunk.written[mid].start <= section.start) {
          low = mid + 1;
          index = mid;
        } else {
          high = mid - 1;
        }
      }
      chunk.written.splice(index + 1, 0, section);
      if (index === -1 || chunk.written[index].end < section.start)
        index++;
      while (index < chunk.written.length - 1 && chunk.written[index].end >= chunk.written[index + 1].start) {
        chunk.written[index].end = Math.max(chunk.written[index].end, chunk.written[index + 1].end);
        chunk.written.splice(index + 1, 1);
      }
    }
    /** @internal */
    _createChunk(includesPosition) {
      const start = Math.floor(includesPosition / this._chunkSize) * this._chunkSize;
      const chunk = {
        start,
        data: new Uint8Array(this._chunkSize),
        written: [],
        shouldFlush: false
      };
      this._chunks.push(chunk);
      this._chunks.sort((a, b) => a.start - b.start);
      return this._chunks.indexOf(chunk);
    }
    /** @internal */
    _tryToFlushChunks(force = false) {
      assert(this._streamWriter);
      for (let i = 0; i < this._chunks.length; i++) {
        const chunk = this._chunks[i];
        if (!chunk.shouldFlush && !force)
          continue;
        for (const section of chunk.written) {
          const position = chunk.start + section.start;
          if (this._monotonicity === true && position !== this._lastFlushEnd) {
            throw new Error("Internal error: Monotonicity violation.");
          }
          const isPartialView = section.start !== 0 || section.end !== chunk.data.byteLength;
          let data;
          if (isPartialView && isWebKit()) {
            data = chunk.data.slice(section.start, section.end);
          } else {
            data = chunk.data.subarray(section.start, section.end);
          }
          void this._streamWriter.write({
            type: "write",
            data,
            position
          }).catch((error) => {
            this._writeError ??= error;
          });
          this._lastFlushEnd = chunk.start + section.end;
        }
        this._chunks.splice(i--, 1);
      }
    }
    /** @internal */
    async _finalize() {
      if (this._chunked) {
        this._tryToFlushChunks(true);
      }
      if (this._writeError !== null) {
        throw this._writeError;
      }
      assert(this._streamWriter);
      await this._streamWriter.ready;
      await this._streamWriter.close();
      this._emit("finalized");
    }
    /** @internal */
    async _release() {
      const writer = this._streamWriter ?? this._writable.getWriter();
      if (writer.desiredSize !== null) {
        await writer.close();
      } else {
      }
    }
  };
  var RangedTarget = class extends Target {
    /** @internal */
    constructor(baseTarget, offset) {
      super();
      this._baseTarget = baseTarget;
      this._offset = offset;
    }
    /** @internal */
    _start() {
    }
    /** @internal */
    _write(data, pos) {
      this._baseTarget._write(data, this._offset + pos);
      this._dispatchWrite(pos, pos + data.byteLength);
    }
    /** @internal */
    _flush() {
      return this._baseTarget._flush();
    }
    /** @internal */
    async _finalize() {
      this._emit("finalized");
    }
    /** @internal */
    async _release() {
    }
    /** @internal */
    _setMonotonicity(monotonicity) {
      super._setMonotonicity(monotonicity);
      this._baseTarget._setMonotonicity(monotonicity);
    }
  };
  var PathedTarget = class {
    /** Creates a new {@link PathedTarget} from a root path and a callback. */
    constructor(rootPath, getTarget) {
      this.rootPath = rootPath;
      this.getTarget = getTarget;
      if (typeof rootPath !== "string") {
        throw new TypeError("rootPath must be a string.");
      }
      if (typeof getTarget !== "function") {
        throw new TypeError("getTarget must be a function.");
      }
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/isobmff/isobmff-muxer.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var GLOBAL_TIMESCALE = 57600;
  var MIN_CHUNK_DURATION = 0.5;
  var getTrackMetadata = (trackData) => {
    const metadata = {};
    const track = trackData.track;
    if (track.metadata.name !== void 0) {
      metadata.name = track.metadata.name;
    }
    return metadata;
  };
  var intoTimescale = (timeInSeconds, timescale, round = true) => {
    const value = timeInSeconds * timescale;
    return round ? Math.round(value) : value;
  };
  var presentationSpan = (trackData) => {
    if (trackData.samples.length === 0) {
      return 0;
    }
    let minTimestamp = Infinity;
    let maxEndTimestamp = -Infinity;
    for (let i = 0; i < trackData.samples.length; i++) {
      const sample = trackData.samples[i];
      if (sample.timestamp < minTimestamp) {
        minTimestamp = sample.timestamp;
      }
      if (sample.timestamp + sample.duration > maxEndTimestamp) {
        maxEndTimestamp = sample.timestamp + sample.duration;
      }
    }
    if (minTimestamp === Infinity) {
      return 0;
    }
    return maxEndTimestamp - minTimestamp;
  };
  var IsobmffMuxer = class extends Muxer {
    constructor(output, format) {
      super(output);
      this.writer = null;
      this.boxWriter = null;
      this.initWriter = null;
      this.initBoxWriter = null;
      this.auxTarget = new BufferTarget();
      this.auxWriter = new Writer(this.auxTarget, false);
      this.auxBoxWriter = new IsobmffBoxWriter(this.auxWriter);
      this.mdat = null;
      this.ftypSize = null;
      this.trackDatas = [];
      this.closedTracks = /* @__PURE__ */ new Set();
      this.allTracksKnown = promiseWithResolvers();
      this.finalizedChunks = [];
      this.wroteFragmentedHeader = false;
      this.nextFragmentNumber = 1;
      this.maxWrittenTimestamp = -Infinity;
      this.minWrittenTimestamp = Infinity;
      this.maxWrittenEndTimestamp = -Infinity;
      this.segmentHeaderSize = null;
      this.format = format;
      this.formatOptions = { ...format._options };
      this.isQuickTime = format instanceof MovOutputFormat;
      this.isCmaf = format instanceof CmafOutputFormat;
      this.minimumFragmentDuration = this.formatOptions.minimumFragmentDuration ?? (format instanceof CmafOutputFormat ? Infinity : 1);
      this.auxWriter.start();
    }
    async start() {
      const release = await this.mutex.acquire();
      try {
        const creationDate = this.output._metadataTags.creationTime === void 0 ? /* @__PURE__ */ new Date() : this.output._metadataTags.creationTime;
        this.creationTime = creationDate ? Math.floor(creationDate.getTime() / 1e3) + TIMESTAMP_OFFSET : 0;
        if (creationDate && this.creationTime <= 0) {
          throw new Error("creationTime must be after 1904-01-01T00:00:00Z for MP4/QuickTime files.");
        }
        if (!this.isCmaf) {
          this.writer = await this.output._getRootWriter((target) => this.formatOptions.fastStart !== void 0 ? this.formatOptions.fastStart === "in-memory" || this.formatOptions.fastStart === "fragmented" : target instanceof BufferTarget);
          this.boxWriter = new IsobmffBoxWriter(this.writer);
          this.fastStart = this.formatOptions.fastStart ?? (this.writer.target instanceof BufferTarget ? "in-memory" : false);
          this.isFragmented = this.fastStart === "fragmented";
        } else {
          this.fastStart = "fragmented";
          this.isFragmented = true;
        }
        if (this.isCmaf) {
          if (!this.output._hasInitTarget()) {
            throw new Error(`CMAF outputs require the initTarget field in OutputOptions to be set; the init segment will be written to it.`);
          }
          const initTarget = await this.output._getInitTarget();
          const initWriter = new Writer(initTarget, true);
          initWriter.start();
          this.initWriter = initWriter;
          this.initBoxWriter = new IsobmffBoxWriter(initWriter);
        }
        const holdsAvc = this.output.tracks.some((x) => x.isVideoTrack() && x.source._codec === "avc");
        {
          const boxWriter = this.initBoxWriter ?? this.boxWriter;
          assert(boxWriter);
          if (this.formatOptions.onFtyp) {
            boxWriter.writer.startTrackingWrites();
          }
          boxWriter.writeBox(ftyp({
            isQuickTime: this.isQuickTime,
            holdsAvc,
            fragmented: this.isFragmented,
            cmaf: this.isCmaf
          }));
          if (this.formatOptions.onFtyp) {
            const { data, start } = boxWriter.writer.stopTrackingWrites();
            this.formatOptions.onFtyp(data, start);
          }
          this.ftypSize = boxWriter.writer.getPos();
          if (this.isCmaf) {
            await this.initWriter.flush();
          }
        }
        if (this.fastStart === "in-memory") {
        } else if (this.fastStart === "reserve") {
          for (const track of this.output.tracks) {
            if (track.metadata.maximumPacketCount === void 0) {
              throw new Error("All tracks must specify maximumPacketCount in their metadata when using fastStart: 'reserve'.");
            }
            if (track.metadata.maximumPacketCount > 2 ** 32 - 1) {
              throw new Error(`Track #${track.id} has a maximumPacketCount of ${track.metadata.maximumPacketCount}, which exceeds the maximum of ${2 ** 32 - 1} packets per track that a non-fragmented file can hold.`);
            }
          }
        } else if (this.isFragmented) {
        } else {
          assert(this.writer);
          assert(this.boxWriter);
          if (this.formatOptions.onMdat) {
            this.writer.startTrackingWrites();
          }
          this.mdat = mdat(true);
          this.boxWriter.writeBox(this.mdat);
        }
        await this.writer?.flush();
        for (const track of this.output.tracks) {
          if (track.isVideoTrack() && track.metadata.decoderConfig) {
            this.getVideoTrackData(track, track.metadata.primingPacket ?? null, { decoderConfig: track.metadata.decoderConfig });
          } else if (track.isAudioTrack() && track.metadata.decoderConfig) {
            this.getAudioTrackData(track, track.metadata.primingPacket ?? null, { decoderConfig: track.metadata.decoderConfig });
          }
        }
      } finally {
        release();
      }
    }
    allTracksAreKnown() {
      for (const track of this.output.tracks) {
        if (!this.closedTracks.has(track) && !this.trackDatas.some((x) => x.track === track)) {
          return false;
        }
      }
      return true;
    }
    async getMimeType() {
      await this.allTracksKnown.promise;
      const codecStrings = this.trackDatas.map((trackData) => {
        if (trackData.type === "video") {
          return trackData.info.decoderConfig.codec;
        } else if (trackData.type === "audio") {
          return trackData.info.decoderConfig.codec;
        } else {
          const map = {
            webvtt: "wvtt"
          };
          return map[trackData.track.source._codec];
        }
      });
      return buildIsobmffMimeType({
        isQuickTime: this.isQuickTime,
        hasVideo: this.trackDatas.some((x) => x.type === "video"),
        hasAudio: this.trackDatas.some((x) => x.type === "audio"),
        codecStrings
      });
    }
    getVideoTrackData(track, packet, meta) {
      const existingTrackData = this.trackDatas.find((x) => x.track === track);
      if (existingTrackData) {
        return existingTrackData;
      }
      validateVideoChunkMetadata(meta, track.source._codec);
      assert(meta);
      assert(meta.decoderConfig);
      const decoderConfig = { ...meta.decoderConfig };
      assert(decoderConfig.codedWidth !== void 0);
      assert(decoderConfig.codedHeight !== void 0);
      let requiresAnnexBTransformation = false;
      if (track.source._codec === "avc" && !decoderConfig.description) {
        if (!packet) {
          throw new Error("No AVC description provided; you must therefore provide a priming packet.");
        }
        const decoderConfigurationRecord = extractAvcDecoderConfigurationRecord(packet.data);
        if (!decoderConfigurationRecord) {
          throw new Error("Couldn't extract an AVCDecoderConfigurationRecord from the AVC packet. Make sure the packets are in Annex B format (as specified in ITU-T-REC-H.264) when not providing a description, or provide a description (must be an AVCDecoderConfigurationRecord as specified in ISO 14496-15) and ensure the packets are in AVCC format.");
        }
        decoderConfig.description = serializeAvcDecoderConfigurationRecord(decoderConfigurationRecord);
        requiresAnnexBTransformation = true;
      } else if (track.source._codec === "hevc" && !decoderConfig.description) {
        if (!packet) {
          throw new Error("No HEVC description provided; you must therefore provide a priming packet.");
        }
        const decoderConfigurationRecord = extractHevcDecoderConfigurationRecord(packet.data);
        if (!decoderConfigurationRecord) {
          throw new Error("Couldn't extract an HEVCDecoderConfigurationRecord from the HEVC packet. Make sure the packets are in Annex B format (as specified in ITU-T-REC-H.265) when not providing a description, or provide a description (must be an HEVCDecoderConfigurationRecord as specified in ISO 14496-15) and ensure the packets are in HEVC format.");
        }
        decoderConfig.description = serializeHevcDecoderConfigurationRecord(decoderConfigurationRecord);
        requiresAnnexBTransformation = true;
      }
      const timescale = computeRationalApproximation(1 / (track.metadata.frameRate ?? GLOBAL_TIMESCALE), 1e6).den;
      const displayAspectWidth = decoderConfig.displayAspectWidth;
      const displayAspectHeight = decoderConfig.displayAspectHeight;
      const pixelAspectRatio = displayAspectWidth === void 0 || displayAspectHeight === void 0 ? { num: 1, den: 1 } : simplifyRational({
        num: displayAspectWidth * decoderConfig.codedHeight,
        den: displayAspectHeight * decoderConfig.codedWidth
      });
      const hasAlphaChannel = decoderConfig.codec === "ap4h" || decoderConfig.codec === "ap4x";
      const newTrackData = {
        muxer: this,
        track,
        type: "video",
        info: {
          width: decoderConfig.codedWidth,
          height: decoderConfig.codedHeight,
          pixelAspectRatio,
          decoderConfig,
          requiresAnnexBTransformation,
          hasAlphaChannel
        },
        timescale,
        samples: [],
        sampleQueue: [],
        timestampProcessingQueue: [],
        timeToSampleTable: [],
        compositionTimeOffsetTable: [],
        lastTimescaleUnits: null,
        lastSample: null,
        startTimestampOffset: null,
        finalizedChunks: [],
        currentChunk: null,
        tfraEntries: [],
        compactlyCodedChunkTable: [],
        avgBitrate: track.source._nominalBitrate ?? track.metadata.averageBitrate ?? 0,
        maxBitrate: track.source._nominalBitrate ?? track.metadata.bitrate ?? 0
      };
      this.trackDatas.push(newTrackData);
      this.trackDatas.sort((a, b) => a.track.id - b.track.id);
      if (this.allTracksAreKnown()) {
        this.allTracksKnown.resolve();
      }
      return newTrackData;
    }
    getAudioTrackData(track, packet, meta) {
      const existingTrackData = this.trackDatas.find((x) => x.track === track);
      if (existingTrackData) {
        return existingTrackData;
      }
      validateAudioChunkMetadata(meta, track.source._codec);
      assert(meta);
      assert(meta.decoderConfig);
      const decoderConfig = { ...meta.decoderConfig };
      let requiresAdtsStripping = false;
      if (track.source._codec === "aac" && !decoderConfig.description) {
        if (!packet) {
          throw new Error("No AAC description provided; you must therefore provide a priming packet.");
        }
        const adtsFrame = readAdtsFrameHeader(FileSlice.tempFromBytes(packet.data));
        if (!adtsFrame) {
          throw new Error("Couldn't parse ADTS header from the AAC packet. Make sure the packets are in ADTS format (as specified in ISO 13818-7) when not providing a description, or provide a description (must be an AudioSpecificConfig as specified in ISO 14496-3) and ensure the packets are raw AAC data.");
        }
        let numberOfChannels;
        let programConfigElement = null;
        if (adtsFrame.channelConfiguration === 0) {
          const headerSize = adtsFrame.crcCheck === null ? MIN_ADTS_FRAME_HEADER_SIZE : MAX_ADTS_FRAME_HEADER_SIZE;
          const result = readAdtsProgramConfigElement(packet.data.subarray(headerSize));
          if (!result) {
            throw new Error("ADTS frames with channel configuration 0 must begin with a program config element.");
          }
          programConfigElement = result.programConfigElement;
          numberOfChannels = getAacProgramConfigElementChannelCount(programConfigElement);
        } else {
          numberOfChannels = aacChannelMap[adtsFrame.channelConfiguration];
        }
        decoderConfig.description = buildAacAudioSpecificConfig({
          objectType: adtsFrame.objectType,
          outputSampleRate: aacFrequencyTable[adtsFrame.samplingFrequencyIndex],
          outputNumberOfChannels: numberOfChannels,
          programConfigElement
        });
        requiresAdtsStripping = true;
      }
      if (!packet) {
        if (track.source._codec === "ac3" || track.source._codec === "eac3") {
          throw new Error("AC-3/E-AC-3 require a priming packet.");
        }
        if (track.source._codec === "dts") {
          throw new Error("DTS requires a priming packet.");
        }
        if (track.source._codec === "truehd") {
          throw new Error("TrueHD requires a priming packet.");
        }
      }
      const newTrackData = {
        muxer: this,
        track,
        type: "audio",
        info: {
          numberOfChannels: meta.decoderConfig.numberOfChannels,
          sampleRate: meta.decoderConfig.sampleRate,
          decoderConfig,
          requiresPcmTransformation: !this.isFragmented && PCM_AUDIO_CODECS.includes(track.source._codec),
          expectedNextPcmPacketTimestamp: null,
          requiresAdtsStripping,
          primingPacket: packet,
          pendingEac3Packets: [],
          preroll: {
            packetCount: 0,
            accumulatedAudioSamples: 0,
            audioSampleDurationHistory: []
          }
        },
        timescale: decoderConfig.sampleRate,
        samples: [],
        sampleQueue: [],
        timestampProcessingQueue: [],
        timeToSampleTable: [],
        compositionTimeOffsetTable: [],
        lastTimescaleUnits: null,
        lastSample: null,
        startTimestampOffset: null,
        finalizedChunks: [],
        currentChunk: null,
        tfraEntries: [],
        compactlyCodedChunkTable: [],
        avgBitrate: track.source._nominalBitrate ?? track.metadata.averageBitrate ?? 0,
        maxBitrate: track.source._nominalBitrate ?? track.metadata.bitrate ?? 0
      };
      this.trackDatas.push(newTrackData);
      this.trackDatas.sort((a, b) => a.track.id - b.track.id);
      if (this.allTracksAreKnown()) {
        this.allTracksKnown.resolve();
      }
      return newTrackData;
    }
    getSubtitleTrackData(track, meta) {
      const existingTrackData = this.trackDatas.find((x) => x.track === track);
      if (existingTrackData) {
        return existingTrackData;
      }
      validateSubtitleMetadata(meta);
      assert(meta);
      assert(meta.config);
      const newTrackData = {
        muxer: this,
        track,
        type: "subtitle",
        info: {
          config: meta.config
        },
        timescale: 1e3,
        // Reasonable
        samples: [],
        sampleQueue: [],
        timestampProcessingQueue: [],
        timeToSampleTable: [],
        compositionTimeOffsetTable: [],
        lastTimescaleUnits: null,
        lastSample: null,
        startTimestampOffset: null,
        finalizedChunks: [],
        currentChunk: null,
        tfraEntries: [],
        compactlyCodedChunkTable: [],
        avgBitrate: track.source._nominalBitrate ?? track.metadata.averageBitrate ?? 0,
        maxBitrate: track.source._nominalBitrate ?? track.metadata.bitrate ?? 0,
        lastCueEndTimestamp: null,
        cueQueue: [],
        nextSourceId: 0,
        cueToSourceId: /* @__PURE__ */ new WeakMap()
      };
      this.trackDatas.push(newTrackData);
      this.trackDatas.sort((a, b) => a.track.id - b.track.id);
      if (this.allTracksAreKnown()) {
        this.allTracksKnown.resolve();
      }
      return newTrackData;
    }
    async addEncodedVideoPacket(track, packet, meta) {
      const release = await this.mutex.acquire();
      try {
        const trackData = this.getVideoTrackData(track, packet, meta);
        let packetData = packet.data;
        if (trackData.info.requiresAnnexBTransformation) {
          const nalUnits = [...iterateNalUnitsInAnnexB(packetData)].map((loc) => packetData.subarray(loc.offset, loc.offset + loc.length));
          if (nalUnits.length === 0) {
            throw new Error("Failed to transform packet data. Make sure all packets are provided in Annex B format, as specified in ITU-T-REC-H.264 and ITU-T-REC-H.265.");
          }
          packetData = concatNalUnitsInLengthPrefixed(nalUnits, 4);
        }
        this.validateTimestamp(trackData.track, packet.timestamp, packet.type === "key");
        const internalSample = this.createSampleForTrack(trackData, packetData, packet.timestamp, packet.duration, packet.type, 0);
        await this.registerSample(trackData, internalSample);
      } finally {
        release();
      }
    }
    async addEncodedAudioPacket(track, packet, meta) {
      const release = await this.mutex.acquire();
      try {
        const trackData = this.getAudioTrackData(track, packet, meta);
        let packetData = packet.data;
        if (trackData.info.requiresAdtsStripping) {
          const adtsFrame = readAdtsFrameHeader(FileSlice.tempFromBytes(packetData));
          if (!adtsFrame) {
            throw new Error("Expected ADTS frame, didn't get one.");
          }
          const headerLength = adtsFrame.crcCheck === null ? MIN_ADTS_FRAME_HEADER_SIZE : MAX_ADTS_FRAME_HEADER_SIZE;
          packetData = packetData.subarray(headerLength);
          if (adtsFrame.channelConfiguration === 0) {
            const result = readAdtsProgramConfigElement(packetData);
            if (result) {
              packetData = packetData.subarray(result.size);
            }
          }
        }
        this.validateTimestamp(trackData.track, packet.timestamp, packet.type === "key");
        if (track.source._codec === "eac3") {
          const frames = splitEac3AudioFrames(packetData);
          const blockCount = frames ? frames.reduce((sum, frame) => sum + frame.blockCount, 0) : 6;
          const pending = trackData.info.pendingEac3Packets;
          const totalBlockCount = pending.reduce((sum, x) => sum + x.blockCount, 0) + blockCount;
          if (totalBlockCount > 6) {
            throw new Error("E-AC-3 frames must add up to exactly six blocks to be muxed into MP4 samples.");
          }
          pending.push({
            packet,
            blockCount
          });
          if (totalBlockCount === 6) {
            await this.writePendingEac3Packets(trackData);
          }
          return;
        }
        let timestamp = packet.timestamp;
        let duration = packet.duration;
        if (trackData.info.requiresPcmTransformation) {
          const pcmInfo = parsePcmCodec(trackData.info.decoderConfig.codec);
          const frameSize = pcmInfo.sampleSize * trackData.info.numberOfChannels;
          duration = packetData.byteLength / frameSize / trackData.info.sampleRate;
          if (trackData.info.expectedNextPcmPacketTimestamp !== null) {
            const diff = timestamp - trackData.info.expectedNextPcmPacketTimestamp;
            if (diff < 0.01) {
              timestamp = trackData.info.expectedNextPcmPacketTimestamp;
            } else {
              const paddedDuration = await this.padWithSilence(trackData, trackData.info.expectedNextPcmPacketTimestamp, diff);
              timestamp = trackData.info.expectedNextPcmPacketTimestamp + paddedDuration;
            }
          }
          trackData.info.expectedNextPcmPacketTimestamp = timestamp + duration;
        }
        const { preroll } = trackData.info;
        let prerollSamples = 0;
        if (track.source._codec === "aac" || track.source._codec === "vorbis") {
          prerollSamples = -Math.min(1, preroll.packetCount);
        } else if (track.source._codec === "mp3") {
          prerollSamples = -Math.min(2, preroll.packetCount);
        } else if (track.source._codec === "opus") {
          const OPUS_PREROLL_SAMPLES = Math.round(OPUS_PRE_ROLL_DURATION * OPUS_SAMPLE_RATE);
          prerollSamples = -preroll.audioSampleDurationHistory.length;
          const toc = parseOpusTocByte(packetData);
          preroll.accumulatedAudioSamples += toc.durationInSamples;
          preroll.audioSampleDurationHistory.push(toc.durationInSamples);
          while (preroll.accumulatedAudioSamples - preroll.audioSampleDurationHistory[0] >= OPUS_PREROLL_SAMPLES) {
            preroll.accumulatedAudioSamples -= preroll.audioSampleDurationHistory.shift();
            assert(preroll.audioSampleDurationHistory.length > 0);
          }
        }
        preroll.packetCount++;
        const internalSample = this.createSampleForTrack(trackData, packetData, timestamp, duration, packet.type, prerollSamples);
        await this.registerSample(trackData, internalSample);
      } finally {
        release();
      }
    }
    async padWithSilence(trackData, timestamp, duration) {
      const deltaInTimescale = intoTimescale(duration, trackData.timescale);
      const { sampleSize, silentValue } = parsePcmCodec(trackData.info.decoderConfig.codec);
      const bytesPerFrame = sampleSize * trackData.info.numberOfChannels;
      const silence = new Uint8Array(bytesPerFrame * Math.min(deltaInTimescale, trackData.timescale)).fill(silentValue);
      for (let offset = 0; offset < deltaInTimescale; offset += trackData.timescale) {
        const frameCount = Math.min(deltaInTimescale - offset, trackData.timescale);
        const paddingSample = this.createSampleForTrack(trackData, silence.subarray(0, bytesPerFrame * frameCount), timestamp + offset / trackData.timescale, frameCount / trackData.timescale, "key", 0);
        await this.registerSample(trackData, paddingSample);
      }
      return deltaInTimescale / trackData.timescale;
    }
    async addSubtitleCue(track, cue, meta) {
      const release = await this.mutex.acquire();
      try {
        const trackData = this.getSubtitleTrackData(track, meta);
        this.validateTimestamp(trackData.track, cue.timestamp, true);
        if (track.source._codec === "webvtt") {
          const start = intoTimescale(cue.timestamp, trackData.timescale) / trackData.timescale;
          const end = intoTimescale(cue.timestamp + cue.duration, trackData.timescale) / trackData.timescale;
          if (end > start) {
            trackData.cueQueue.push({
              cue,
              start,
              end
            });
          }
          await this.processWebVTTCues(trackData, start);
        } else {
        }
      } finally {
        release();
      }
    }
    async processWebVTTCues(trackData, until) {
      while (trackData.cueQueue.length > 0) {
        trackData.lastCueEndTimestamp ??= Math.min(0, trackData.cueQueue[0].start);
        const timestamps = /* @__PURE__ */ new Set([]);
        for (const { start, end } of trackData.cueQueue) {
          assert(start <= until);
          assert(trackData.lastCueEndTimestamp <= end);
          timestamps.add(Math.max(start, trackData.lastCueEndTimestamp));
          timestamps.add(end);
        }
        const sortedTimestamps = [...timestamps].sort((a, b) => a - b);
        const sampleStart = sortedTimestamps[0];
        const sampleEnd = sortedTimestamps[1] ?? sampleStart;
        if (until < sampleEnd) {
          break;
        }
        if (trackData.lastCueEndTimestamp < sampleStart) {
          this.auxWriter.seek(0);
          const box2 = vtte();
          this.auxBoxWriter.writeBox(box2);
          const body2 = this.auxTarget._getSlice(0, this.auxWriter.getPos());
          const sample2 = this.createSampleForTrack(trackData, body2, trackData.lastCueEndTimestamp, sampleStart - trackData.lastCueEndTimestamp, "key", 0);
          await this.registerSample(trackData, sample2);
          trackData.lastCueEndTimestamp = sampleStart;
        }
        this.auxWriter.seek(0);
        for (let i = 0; i < trackData.cueQueue.length; i++) {
          const { cue, start, end } = trackData.cueQueue[i];
          if (start >= sampleEnd) {
            break;
          }
          inlineTimestampRegex.lastIndex = 0;
          const containsTimestamp = inlineTimestampRegex.test(cue.text);
          let sourceId = trackData.cueToSourceId.get(cue);
          if (sourceId === void 0 && sampleEnd < end) {
            sourceId = trackData.nextSourceId++;
            trackData.cueToSourceId.set(cue, sourceId);
          }
          if (cue.notes) {
            const box3 = vtta(cue.notes);
            this.auxBoxWriter.writeBox(box3);
          }
          const box2 = vttc(cue.text, containsTimestamp ? sampleStart : null, cue.identifier ?? null, cue.settings ?? null, sourceId ?? null);
          this.auxBoxWriter.writeBox(box2);
          if (end === sampleEnd) {
            trackData.cueQueue.splice(i--, 1);
          }
        }
        const body = this.auxTarget._getSlice(0, this.auxWriter.getPos());
        const sample = this.createSampleForTrack(trackData, body, sampleStart, sampleEnd - sampleStart, "key", 0);
        await this.registerSample(trackData, sample);
        trackData.lastCueEndTimestamp = sampleEnd;
      }
    }
    createSampleForTrack(trackData, data, timestamp, duration, type, prerollSamples) {
      const sample = {
        timestamp,
        decodeTimestamp: timestamp,
        // This may be refined later
        duration,
        data,
        size: data.byteLength,
        type,
        timescaleUnitsToNextSample: intoTimescale(duration, trackData.timescale),
        // Will be refined
        prerollSamples
      };
      return sample;
    }
    processTimestamps(trackData, nextSample) {
      if (trackData.timestampProcessingQueue.length === 0) {
        return;
      }
      if (trackData.type === "audio" && trackData.info.requiresPcmTransformation) {
        assert(!this.isFragmented);
        trackData.startTimestampOffset ??= trackData.timestampProcessingQueue[0].timestamp;
        let totalDuration = 0;
        for (let i = 0; i < trackData.timestampProcessingQueue.length; i++) {
          const sample = trackData.timestampProcessingQueue[i];
          const duration = intoTimescale(sample.duration, trackData.timescale);
          totalDuration += duration;
        }
        if (trackData.timeToSampleTable.length === 0) {
          trackData.timeToSampleTable.push({
            sampleCount: totalDuration,
            sampleDelta: 1
          });
        } else {
          const lastEntry = last(trackData.timeToSampleTable);
          lastEntry.sampleCount += totalDuration;
        }
        trackData.timestampProcessingQueue.length = 0;
        return;
      }
      const queue = trackData.timestampProcessingQueue;
      const sortedTimestamps = queue.map((x) => x.timestamp).sort((a, b) => a - b);
      const firstTimestampInTimescale = intoTimescale(sortedTimestamps[0], trackData.timescale);
      if (this.isFragmented) {
        trackData.startTimestampOffset ??= Math.min(sortedTimestamps[0], 0);
      } else {
        trackData.startTimestampOffset ??= sortedTimestamps[0];
      }
      let groupStartTimescaleUnits;
      if (trackData.lastTimescaleUnits === null) {
        groupStartTimescaleUnits = firstTimestampInTimescale;
      } else {
        assert(trackData.lastSample);
        groupStartTimescaleUnits = Math.round(trackData.lastTimescaleUnits) + trackData.lastSample.timescaleUnitsToNextSample;
      }
      let lastDecodeStep = 0;
      for (let i = 0; i < queue.length; i++) {
        const sample = queue[i];
        const decodeTimescaleUnits = groupStartTimescaleUnits + intoTimescale(sortedTimestamps[i], trackData.timescale) - firstTimestampInTimescale;
        sample.decodeTimestamp = decodeTimescaleUnits / trackData.timescale;
        const sampleCompositionTimeOffset = intoTimescale(sample.timestamp, trackData.timescale) - decodeTimescaleUnits;
        const durationInTimescale = intoTimescale(sample.duration, trackData.timescale);
        if (trackData.lastTimescaleUnits !== null) {
          assert(trackData.lastSample);
          const timescaleUnits = intoTimescale(sample.decodeTimestamp, trackData.timescale, false);
          const delta = Math.round(timescaleUnits - trackData.lastTimescaleUnits);
          assert(delta >= 0);
          trackData.lastTimescaleUnits += delta;
          trackData.lastSample.timescaleUnitsToNextSample = delta;
          lastDecodeStep = delta;
          if (!this.isFragmented) {
            let lastTableEntry = last(trackData.timeToSampleTable);
            assert(lastTableEntry);
            if (lastTableEntry.sampleCount === 1) {
              lastTableEntry.sampleDelta = delta;
              const entryBefore = trackData.timeToSampleTable[trackData.timeToSampleTable.length - 2];
              if (entryBefore && entryBefore.sampleDelta === delta) {
                entryBefore.sampleCount++;
                trackData.timeToSampleTable.pop();
                lastTableEntry = entryBefore;
              }
            } else if (lastTableEntry.sampleDelta !== delta) {
              lastTableEntry.sampleCount--;
              trackData.timeToSampleTable.push(lastTableEntry = {
                sampleCount: 1,
                sampleDelta: delta
              });
            }
            if (lastTableEntry.sampleDelta === durationInTimescale) {
              lastTableEntry.sampleCount++;
            } else {
              trackData.timeToSampleTable.push({
                sampleCount: 1,
                sampleDelta: durationInTimescale
              });
            }
            const lastCompositionTimeOffsetTableEntry = last(trackData.compositionTimeOffsetTable);
            assert(lastCompositionTimeOffsetTableEntry);
            if (lastCompositionTimeOffsetTableEntry.sampleCompositionTimeOffset === sampleCompositionTimeOffset) {
              lastCompositionTimeOffsetTableEntry.sampleCount++;
            } else {
              trackData.compositionTimeOffsetTable.push({
                sampleCount: 1,
                sampleCompositionTimeOffset
              });
            }
          }
        } else {
          trackData.lastTimescaleUnits = intoTimescale(sample.decodeTimestamp, trackData.timescale, false);
          if (!this.isFragmented) {
            trackData.timeToSampleTable.push({
              sampleCount: 1,
              sampleDelta: durationInTimescale
            });
            trackData.compositionTimeOffsetTable.push({
              sampleCount: 1,
              sampleCompositionTimeOffset
            });
          }
        }
        trackData.lastSample = sample;
      }
      trackData.timestampProcessingQueue.length = 0;
      assert(trackData.lastSample);
      assert(trackData.lastTimescaleUnits !== null);
      if (nextSample) {
        const nextTimestampInTimescale = intoTimescale(nextSample.timestamp, trackData.timescale);
        const stepToNextKeyFrame = nextTimestampInTimescale - Math.round(trackData.lastTimescaleUnits);
        trackData.lastSample.timescaleUnitsToNextSample = stepToNextKeyFrame > 0 ? stepToNextKeyFrame : lastDecodeStep;
      }
    }
    async registerSample(trackData, sample) {
      if (sample.type === "key") {
        this.processTimestamps(trackData, sample);
      }
      trackData.timestampProcessingQueue.push(sample);
      trackData.sampleQueue.push(sample);
      await this.interleaveSamples();
    }
    async addSampleToTrack(trackData, sample) {
      if (!this.isFragmented) {
        trackData.samples.push(sample);
        if (this.fastStart === "reserve") {
          const maximumPacketCount = trackData.track.metadata.maximumPacketCount;
          assert(maximumPacketCount !== void 0);
          if (trackData.samples.length > maximumPacketCount) {
            throw new Error(`Track #${trackData.track.id} has already reached the maximum packet count (${maximumPacketCount}). Either add fewer packets or increase the maximum packet count.`);
          }
        }
      }
      let beginNewChunk = false;
      if (!trackData.currentChunk) {
        beginNewChunk = true;
      } else {
        trackData.currentChunk.startTimestamp = Math.min(trackData.currentChunk.startTimestamp, sample.timestamp);
        const currentChunkDuration = sample.timestamp - trackData.currentChunk.startTimestamp;
        if (this.isFragmented) {
          const keyFrameQueuedEverywhere = this.trackDatas.every((otherTrackData) => {
            if (trackData === otherTrackData) {
              return sample.type === "key";
            }
            const firstQueuedSample = otherTrackData.sampleQueue[0];
            if (firstQueuedSample) {
              return firstQueuedSample.type === "key";
            }
            return this.closedTracks.has(otherTrackData.track);
          });
          const startOffsetsKnown = this.wroteFragmentedHeader || this.trackDatas.every((x) => x.startTimestampOffset !== null || this.closedTracks.has(x.track));
          if (currentChunkDuration >= this.minimumFragmentDuration && keyFrameQueuedEverywhere && sample.timestamp > this.maxWrittenTimestamp && startOffsetsKnown) {
            beginNewChunk = true;
            await this.finalizeFragment();
          }
        } else {
          beginNewChunk = currentChunkDuration >= MIN_CHUNK_DURATION;
        }
      }
      if (beginNewChunk) {
        if (!this.isFragmented) {
          const tracksToFinalize = this.trackDatas.filter((x) => x.currentChunk && sample.timestamp - x.currentChunk.startTimestamp >= MIN_CHUNK_DURATION).sort((a, b) => a.currentChunk.startTimestamp - b.currentChunk.startTimestamp);
          for (const otherTrackData of tracksToFinalize) {
            await this.finalizeCurrentChunk(otherTrackData);
          }
        }
        trackData.currentChunk = {
          startTimestamp: sample.timestamp,
          samples: [],
          offset: null,
          moofOffset: null
        };
      }
      assert(trackData.currentChunk);
      trackData.currentChunk.samples.push(sample);
      if (this.isFragmented) {
        this.maxWrittenTimestamp = Math.max(this.maxWrittenTimestamp, sample.timestamp);
        this.maxWrittenEndTimestamp = Math.max(this.maxWrittenEndTimestamp, sample.timestamp + sample.duration);
        this.minWrittenTimestamp = Math.min(this.minWrittenTimestamp, sample.timestamp);
      }
    }
    async finalizeCurrentChunk(trackData) {
      assert(!this.isFragmented);
      assert(this.writer);
      const chunk = trackData.currentChunk;
      assert(chunk);
      trackData.currentChunk = null;
      trackData.finalizedChunks.push(chunk);
      let sampleCount = chunk.samples.length;
      if (trackData.type === "audio" && trackData.info.requiresPcmTransformation) {
        sampleCount = chunk.samples.reduce((acc, sample) => acc + intoTimescale(sample.duration, trackData.timescale), 0);
      }
      if (trackData.compactlyCodedChunkTable.length === 0 || last(trackData.compactlyCodedChunkTable).samplesPerChunk !== sampleCount) {
        trackData.compactlyCodedChunkTable.push({
          firstChunk: trackData.finalizedChunks.length,
          // 1-indexed
          samplesPerChunk: sampleCount
        });
      }
      if (this.fastStart === "in-memory") {
        chunk.offset = 0;
        this.finalizedChunks.push(chunk);
        return;
      }
      chunk.offset = this.writer.getPos();
      for (const sample of chunk.samples) {
        assert(sample.data);
        this.writer.write(sample.data);
        sample.data = null;
      }
      chunk.samples.length = 0;
      await this.writer.flush();
    }
    async interleaveSamples(isFinalCall = false) {
      if (!isFinalCall && !this.allTracksAreKnown()) {
        return;
      }
      if (this.fastStart === "reserve" && !this.mdat) {
        await this.createFastStartReserveMdat();
      }
      outer: while (true) {
        let trackWithMinTimestamp = null;
        let minTimestamp = Infinity;
        for (const trackData of this.trackDatas) {
          if (!isFinalCall && trackData.sampleQueue.length === 0 && !this.closedTracks.has(trackData.track)) {
            break outer;
          }
          if (trackData.sampleQueue.length > 0 && trackData.sampleQueue[0].timestamp < minTimestamp) {
            trackWithMinTimestamp = trackData;
            minTimestamp = trackData.sampleQueue[0].timestamp;
          }
        }
        if (!trackWithMinTimestamp) {
          break;
        }
        const sample = trackWithMinTimestamp.sampleQueue.shift();
        await this.addSampleToTrack(trackWithMinTimestamp, sample);
      }
    }
    async finalizeFragment(flushWriter = !this.isCmaf) {
      assert(this.isFragmented);
      if (!this.wroteFragmentedHeader) {
        this.wroteFragmentedHeader = true;
        const boxWriter = this.initBoxWriter ?? this.boxWriter;
        assert(boxWriter);
        if (this.formatOptions.onMoov) {
          boxWriter.writer.startTrackingWrites();
        }
        this.ensureOneEnabledTrack();
        const movieBox = moov(this);
        boxWriter.writeBox(movieBox);
        if (this.formatOptions.onMoov) {
          const { data, start } = boxWriter.writer.stopTrackingWrites();
          this.formatOptions.onMoov(data, start);
        }
        if (this.isCmaf) {
          assert(this.initWriter);
          await this.initWriter.flush();
          await this.initWriter.finalize();
          this.writer = await this.output._getRootWriter(true);
          this.boxWriter = new IsobmffBoxWriter(this.writer);
          const stypSize = this.boxWriter.measureBox(styp());
          const sidxSize = this.boxWriter.measureBox(sidx(this, 0));
          this.segmentHeaderSize = stypSize + sidxSize;
          this.writer.seek(this.segmentHeaderSize);
        }
      }
      assert(this.writer);
      assert(this.boxWriter);
      const tracksInFragment = this.trackDatas.filter((x) => x.currentChunk);
      if (tracksInFragment.length === 0) {
        if (flushWriter) {
          await this.writer.flush();
        }
        return;
      }
      const fragmentNumber = this.nextFragmentNumber++;
      const moofBox = moof(fragmentNumber, tracksInFragment);
      const moofOffset = this.writer.getPos();
      const mdatStartPos = moofOffset + this.boxWriter.measureBox(moofBox);
      let currentPos = mdatStartPos + MIN_BOX_HEADER_SIZE;
      let fragmentStartTimestamp = Infinity;
      for (let i = 0; i < tracksInFragment.length; i++) {
        const trackData = tracksInFragment[i];
        assert(trackData.currentChunk);
        assert(trackData.startTimestampOffset !== null);
        fragmentStartTimestamp = Math.min(fragmentStartTimestamp, trackData.currentChunk.startTimestamp);
        trackData.currentChunk.offset = currentPos;
        trackData.currentChunk.moofOffset = moofOffset;
        trackData.currentChunk.startTimestamp -= trackData.startTimestampOffset;
        for (const sample of trackData.currentChunk.samples) {
          currentPos += sample.size;
          sample.timestamp -= trackData.startTimestampOffset;
          sample.decodeTimestamp -= trackData.startTimestampOffset;
        }
      }
      let mdatSize = currentPos - mdatStartPos;
      const needsLargeMdatSize = mdatSize >= 2 ** 32;
      if (needsLargeMdatSize) {
        for (const trackData of tracksInFragment) {
          trackData.currentChunk.offset += MAX_BOX_HEADER_SIZE - MIN_BOX_HEADER_SIZE;
        }
        mdatSize += MAX_BOX_HEADER_SIZE - MIN_BOX_HEADER_SIZE;
      }
      if (last(tracksInFragment).currentChunk.offset - moofOffset >= 2 ** 31) {
        throw new Error("The data of a fragment's track must start less than 2 GiB after its moof box; use shorter fragments.");
      }
      if (this.formatOptions.onMoof) {
        this.writer.startTrackingWrites();
      }
      const newMoofBox = moof(fragmentNumber, tracksInFragment);
      this.boxWriter.writeBox(newMoofBox);
      if (this.formatOptions.onMoof) {
        const { data, start } = this.writer.stopTrackingWrites();
        this.formatOptions.onMoof(data, start, fragmentStartTimestamp);
      }
      assert(this.writer.getPos() === mdatStartPos);
      if (this.formatOptions.onMdat) {
        this.writer.startTrackingWrites();
      }
      const mdatBox = mdat(needsLargeMdatSize);
      mdatBox.size = mdatSize;
      this.boxWriter.writeBox(mdatBox);
      this.writer.seek(mdatStartPos + (needsLargeMdatSize ? MAX_BOX_HEADER_SIZE : MIN_BOX_HEADER_SIZE));
      for (const trackData of tracksInFragment) {
        for (const sample of trackData.currentChunk.samples) {
          this.writer.write(sample.data);
          sample.data = null;
        }
      }
      if (this.formatOptions.onMdat) {
        const { data, start } = this.writer.stopTrackingWrites();
        this.formatOptions.onMdat(data, start);
      }
      for (let i = 0; i < tracksInFragment.length; i++) {
        const trackData = tracksInFragment[i];
        assert(trackData.currentChunk);
        if (!this.isCmaf) {
          const sampleIndex = trackData.currentChunk.samples.findIndex((sample) => sample.type === "key");
          if (sampleIndex !== -1) {
            trackData.tfraEntries.push({
              timestamp: trackData.currentChunk.samples[sampleIndex].timestamp,
              moofOffset,
              trafIndex: i,
              sampleIndex
            });
          }
        }
        trackData.currentChunk = null;
      }
      if (flushWriter) {
        await this.writer.flush();
      }
    }
    async createFastStartReserveMdat() {
      assert(this.writer);
      assert(this.boxWriter);
      this.ensureOneEnabledTrack();
      const moovBox = moov(this);
      const moovSize = this.boxWriter.measureBox(moovBox);
      const reservedSize = moovSize + this.computeSampleTableSizeUpperBound() + 4096;
      assert(this.ftypSize !== null);
      this.writer.seek(this.ftypSize + reservedSize);
      if (this.formatOptions.onMdat) {
        this.writer.startTrackingWrites();
      }
      this.mdat = mdat(true);
      this.boxWriter.writeBox(this.mdat);
    }
    computeSampleTableSizeUpperBound() {
      assert(this.fastStart === "reserve");
      let upperBound = 0;
      for (const trackData of this.trackDatas) {
        const n = trackData.track.metadata.maximumPacketCount;
        assert(n !== void 0);
        upperBound += (4 + 4) * Math.ceil(2 / 3 * n);
        upperBound += 4 * n;
        upperBound += (4 + 4) * Math.ceil(2 / 3 * n);
        upperBound += (4 + 4 + 4) * Math.ceil(2 / 3 * n);
        upperBound += 4 * n;
        upperBound += 8 * n;
        if (trackData.type === "audio") {
          upperBound += 2 * n;
          upperBound += (4 + 4) * n;
        }
      }
      return upperBound;
    }
    async onTrackClose(track) {
      const release = await this.mutex.acquire();
      try {
        const trackData = this.trackDatas.find((x) => x.track === track);
        if (trackData?.type === "subtitle" && track.source._codec === "webvtt") {
          await this.processWebVTTCues(trackData, Infinity);
        }
        if (trackData?.type === "audio" && trackData.info.pendingEac3Packets.length > 0) {
          await this.writePendingEac3Packets(trackData);
        }
        this.closedTracks.add(track);
        if (trackData) {
          this.processTimestamps(trackData);
        }
        if (this.allTracksAreKnown()) {
          this.allTracksKnown.resolve();
        }
        await this.interleaveSamples();
      } finally {
        release();
      }
    }
    ensureOneEnabledTrack() {
      for (const type of ["video", "audio", "subtitle"]) {
        const tracks = this.trackDatas.filter((t) => t.type === type);
        if (tracks.length === 0) {
          continue;
        }
        const hasEnabled = tracks.some((t) => t.track.metadata.disposition?.default !== false);
        if (!hasEnabled) {
          const firstTrack = tracks[0];
          firstTrack.track.metadata.disposition = {
            ...firstTrack.track.metadata.disposition,
            default: true
          };
        }
      }
    }
    /** Internal function for external callers who want to full control fragment boundaries. */
    async forceFragmentFinalization() {
      assert(this.isFragmented);
      const release = await this.mutex.acquire();
      try {
        for (const trackData of this.trackDatas) {
          if (trackData.type === "subtitle" && trackData.track.source._codec === "webvtt") {
            await this.processWebVTTCues(trackData, Infinity);
          }
          this.processTimestamps(trackData);
        }
        await this.interleaveSamples(true);
        await this.finalizeFragment();
      } finally {
        release();
      }
    }
    async writePendingEac3Packets(trackData) {
      const packets = trackData.info.pendingEac3Packets.map((x) => x.packet);
      trackData.info.pendingEac3Packets.length = 0;
      let data = packets[0].data;
      if (packets.length > 1) {
        data = new Uint8Array(packets.reduce((sum, packet) => sum + packet.data.byteLength, 0));
        let offset = 0;
        for (const packet of packets) {
          data.set(packet.data, offset);
          offset += packet.data.byteLength;
        }
      }
      const duration = packets.reduce((sum, packet) => sum + packet.duration, 0);
      const sample = this.createSampleForTrack(trackData, data, packets[0].timestamp, duration, "key", 0);
      await this.registerSample(trackData, sample);
    }
    /** Finalizes the file, making it ready for use. Must be called after all video and audio chunks have been added. */
    async finalize() {
      const release = await this.mutex.acquire();
      this.allTracksKnown.resolve();
      this.ensureOneEnabledTrack();
      for (const trackData of this.trackDatas) {
        if (trackData.type === "subtitle" && trackData.track.source._codec === "webvtt") {
          await this.processWebVTTCues(trackData, Infinity);
        }
        if (trackData.type === "audio" && trackData.info.pendingEac3Packets.length > 0) {
          await this.writePendingEac3Packets(trackData);
        }
        this.closedTracks.add(trackData.track);
        this.processTimestamps(trackData);
      }
      await this.interleaveSamples(true);
      if (this.isFragmented) {
        await this.finalizeFragment(false);
      } else {
        const tracksToFinalize = this.trackDatas.filter((x) => x.currentChunk).sort((a, b) => a.currentChunk.startTimestamp - b.currentChunk.startTimestamp);
        for (const trackData of tracksToFinalize) {
          await this.finalizeCurrentChunk(trackData);
        }
        for (const trackData of this.trackDatas) {
          const span = presentationSpan(trackData);
          if (span > 0) {
            let totalBytes = 0;
            for (const sample of trackData.samples) {
              totalBytes += sample.size;
            }
            trackData.avgBitrate = Math.round(8 * totalBytes / span);
          } else {
            trackData.avgBitrate = 0;
          }
          let windowStart = 0;
          let windowBytes = 0;
          let maxWindowBytes = 0;
          for (let i = 0; i < trackData.samples.length; i++) {
            const sample = trackData.samples[i];
            windowBytes += sample.size;
            while (sample.decodeTimestamp - trackData.samples[windowStart].decodeTimestamp >= 1) {
              windowBytes -= trackData.samples[windowStart].size;
              windowStart++;
            }
            maxWindowBytes = Math.max(maxWindowBytes, windowBytes);
          }
          trackData.maxBitrate = 8 * maxWindowBytes;
          if (trackData.startTimestampOffset !== null) {
            for (let i = 0; i < trackData.samples.length; i++) {
              const sample = trackData.samples[i];
              sample.timestamp -= trackData.startTimestampOffset;
              sample.decodeTimestamp -= trackData.startTimestampOffset;
            }
          }
        }
      }
      assert(this.writer);
      assert(this.boxWriter);
      if (this.fastStart === "in-memory") {
        this.mdat = mdat(false);
        let mdatSize;
        let previousHeaderSize = null;
        while (true) {
          const movieBoxSize = this.boxWriter.measureBox(moov(this));
          const mdatHeaderSize = this.boxWriter.measureBox(this.mdat);
          const headerSize = movieBoxSize + mdatHeaderSize;
          if (headerSize === previousHeaderSize) {
            break;
          }
          previousHeaderSize = headerSize;
          mdatSize = mdatHeaderSize;
          let currentChunkPos = this.writer.getPos() + headerSize;
          for (const chunk of this.finalizedChunks) {
            chunk.offset = currentChunkPos;
            for (const { data } of chunk.samples) {
              assert(data);
              currentChunkPos += data.byteLength;
              mdatSize += data.byteLength;
            }
          }
          if (mdatSize >= 2 ** 32) {
            this.mdat.largeSize = true;
          }
        }
        if (this.formatOptions.onMoov) {
          this.writer.startTrackingWrites();
        }
        const movieBox = moov(this);
        this.boxWriter.writeBox(movieBox);
        if (this.formatOptions.onMoov) {
          const { data, start } = this.writer.stopTrackingWrites();
          this.formatOptions.onMoov(data, start);
        }
        if (this.formatOptions.onMdat) {
          this.writer.startTrackingWrites();
        }
        this.mdat.size = mdatSize;
        this.boxWriter.writeBox(this.mdat);
        for (const chunk of this.finalizedChunks) {
          for (const sample of chunk.samples) {
            assert(sample.data);
            this.writer.write(sample.data);
            sample.data = null;
          }
          await this.writer.flush();
        }
        if (this.formatOptions.onMdat) {
          const { data, start } = this.writer.stopTrackingWrites();
          this.formatOptions.onMdat(data, start);
        }
      } else if (this.isFragmented) {
        if (this.isCmaf) {
          const contentSize = this.segmentHeaderSize !== null ? this.writer.getPos() - this.segmentHeaderSize : 0;
          if (contentSize >= 2 ** 31) {
            throw new Error("CMAF segments must be smaller than 2 GiB, as their sidx box can't index anything larger.");
          }
          this.writer.seek(0);
          this.boxWriter.writeBox(styp());
          this.boxWriter.writeBox(sidx(this, contentSize));
        } else {
          const startPos = this.writer.getPos();
          const mfraBox = mfra(this.trackDatas);
          this.boxWriter.writeBox(mfraBox);
          const mfraBoxSize = this.writer.getPos() - startPos;
          this.writer.seek(this.writer.getPos() - 4);
          this.boxWriter.writeU32(mfraBoxSize);
        }
      } else {
        assert(this.mdat);
        const mdatPos = this.boxWriter.offsets.get(this.mdat);
        assert(mdatPos !== void 0);
        const mdatSize = this.writer.getPos() - mdatPos;
        this.mdat.size = mdatSize;
        this.mdat.largeSize = mdatSize >= 2 ** 32;
        this.boxWriter.patchBox(this.mdat);
        if (this.formatOptions.onMdat) {
          const { data, start } = this.writer.stopTrackingWrites();
          this.formatOptions.onMdat(data, start);
        }
        const movieBox = moov(this);
        if (this.fastStart === "reserve") {
          assert(this.ftypSize !== null);
          const reservedSpace = this.boxWriter.offsets.get(this.mdat) - this.ftypSize;
          const moovSize = this.boxWriter.measureBox(movieBox);
          if (moovSize + 8 > reservedSpace) {
            throw new Error(`The moov box (${moovSize} bytes) plus a free box (8 bytes) exceed the space reserved for them (${reservedSpace} bytes) with fastStart: 'reserve'. This is a bug; please report it.`);
          }
          this.writer.seek(this.ftypSize + moovSize);
          this.boxWriter.writeBox(free(reservedSpace - moovSize));
          this.writer.seek(this.ftypSize);
        }
        if (this.formatOptions.onMoov) {
          this.writer.startTrackingWrites();
        }
        this.boxWriter.writeBox(movieBox);
        if (this.formatOptions.onMoov) {
          const { data, start } = this.writer.stopTrackingWrites();
          this.formatOptions.onMoov(data, start);
        }
      }
      release();
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/output-format.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var OutputFormat = class {
    /**
     * Whether this output format supports video rotation metadata.
     * @deprecated Use {@link OutputFormat.supportsVideoTransformationMetadata} instead.
     */
    get supportsVideoRotationMetadata() {
      return this.supportsVideoTransformationMetadata;
    }
    /**
     * Whether this output format, as configured, requires {@link BaseTrackMetadata.maximumPacketCount} to be set in
     * the metadata of every track added to it.
     */
    get requiresMaximumPacketCount() {
      return false;
    }
    /** Returns a list of video codecs that this output format can contain. */
    getSupportedVideoCodecs() {
      return this.getSupportedCodecs().filter((codec) => VIDEO_CODECS.includes(codec));
    }
    /** Returns a list of audio codecs that this output format can contain. */
    getSupportedAudioCodecs() {
      return this.getSupportedCodecs().filter((codec) => AUDIO_CODECS.includes(codec));
    }
    /** Returns a list of subtitle codecs that this output format can contain. */
    getSupportedSubtitleCodecs() {
      return this.getSupportedCodecs().filter((codec) => SUBTITLE_CODECS.includes(codec));
    }
    /** @internal */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _codecUnsupportedHint(codec) {
      return "";
    }
    /** @internal */
    _isFragmentedIsobmff() {
      return false;
    }
    /** @internal */
    _withoutXingHeader() {
      return this;
    }
  };
  var IsobmffOutputFormat = class extends OutputFormat {
    /** Internal constructor. */
    constructor(options = {}) {
      if (!options || typeof options !== "object") {
        throw new TypeError("options must be an object.");
      }
      if (options.fastStart !== void 0 && ![false, "in-memory", "reserve", "fragmented"].includes(options.fastStart)) {
        throw new TypeError("options.fastStart, when provided, must be false, 'in-memory', 'reserve', or 'fragmented'.");
      }
      if (options.minimumFragmentDuration !== void 0 && (!isNumber(options.minimumFragmentDuration) || options.minimumFragmentDuration < 0)) {
        throw new TypeError("options.minimumFragmentDuration, when provided, must be a non-negative number.");
      }
      if (options.onFtyp !== void 0 && typeof options.onFtyp !== "function") {
        throw new TypeError("options.onFtyp, when provided, must be a function.");
      }
      if (options.onMoov !== void 0 && typeof options.onMoov !== "function") {
        throw new TypeError("options.onMoov, when provided, must be a function.");
      }
      if (options.onMdat !== void 0 && typeof options.onMdat !== "function") {
        throw new TypeError("options.onMdat, when provided, must be a function.");
      }
      if (options.onMoof !== void 0 && typeof options.onMoof !== "function") {
        throw new TypeError("options.onMoof, when provided, must be a function.");
      }
      if (options.metadataFormat !== void 0 && !["mdir", "mdta", "udta", "auto"].includes(options.metadataFormat)) {
        throw new TypeError("options.metadataFormat, when provided, must be either 'auto', 'mdir', 'mdta', or 'udta'.");
      }
      super();
      this._options = options;
    }
    getSupportedTrackCounts() {
      const max = 2 ** 32 - 1;
      return {
        video: { min: 0, max },
        audio: { min: 0, max },
        subtitle: { min: 0, max },
        total: { min: 0, max }
      };
    }
    get supportsVideoTransformationMetadata() {
      return true;
    }
    get supportsTimestampedMediaData() {
      return true;
    }
    get negativeTimestampSupport() {
      return "full";
    }
    get requiresMaximumPacketCount() {
      return this._options.fastStart === "reserve";
    }
    /** @internal */
    _createMuxer(output) {
      return new IsobmffMuxer(output, this);
    }
    /** @internal */
    _isFragmentedIsobmff() {
      return this._options.fastStart === "fragmented";
    }
  };
  var Mp4OutputFormat = class extends IsobmffOutputFormat {
    /** Creates a new {@link Mp4OutputFormat} configured with the specified `options`. */
    constructor(options) {
      super(options);
    }
    /** @internal */
    get _name() {
      return "MP4";
    }
    get fileExtension() {
      return ".mp4";
    }
    get mimeType() {
      return "video/mp4";
    }
    getSupportedCodecs() {
      return [
        ...VIDEO_CODECS,
        ...NON_PCM_AUDIO_CODECS,
        // These are supported via ISO/IEC 23003-5:
        "pcm-s16",
        "pcm-s16be",
        "pcm-s24",
        "pcm-s24be",
        "pcm-s32",
        "pcm-s32be",
        "pcm-f32",
        "pcm-f32be",
        "pcm-f64",
        "pcm-f64be",
        ...SUBTITLE_CODECS
      ];
    }
    /** @internal */
    _codecUnsupportedHint(codec) {
      if (new MovOutputFormat().getSupportedCodecs().includes(codec)) {
        return " Switching to MOV will grant support for this codec.";
      }
      return "";
    }
  };
  var CmafOutputFormat = class extends IsobmffOutputFormat {
    /** Creates a new {@link CmafOutputFormat} configured with the specified `options`. */
    constructor(options) {
      super(options);
    }
    /** @internal */
    get _name() {
      return "CMAF";
    }
    get fileExtension() {
      return ".m4s";
    }
    get mimeType() {
      return "video/mp4";
    }
    getSupportedCodecs() {
      return [
        ...VIDEO_CODECS,
        ...NON_PCM_AUDIO_CODECS,
        // These are supported via ISO/IEC 23003-5:
        "pcm-s16",
        "pcm-s16be",
        "pcm-s24",
        "pcm-s24be",
        "pcm-s32",
        "pcm-s32be",
        "pcm-f32",
        "pcm-f32be",
        "pcm-f64",
        "pcm-f64be",
        ...SUBTITLE_CODECS
      ];
    }
  };
  var MovOutputFormat = class extends IsobmffOutputFormat {
    /** Creates a new {@link MovOutputFormat} configured with the specified `options`. */
    constructor(options) {
      super(options);
    }
    /** @internal */
    get _name() {
      return "MOV";
    }
    get fileExtension() {
      return ".mov";
    }
    get mimeType() {
      return "video/quicktime";
    }
    getSupportedCodecs() {
      return [
        ...VIDEO_CODECS,
        ...AUDIO_CODECS
      ];
    }
    /** @internal */
    _codecUnsupportedHint(codec) {
      if (new Mp4OutputFormat().getSupportedCodecs().includes(codec)) {
        return " Switching to MP4 will grant support for this codec.";
      }
      return "";
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/output.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var ALL_TRACK_TYPES = ["video", "audio", "subtitle"];
  var OutputTrack = class _OutputTrack {
    /** @internal */
    constructor(id, output, type, source2, metadata) {
      this.id = id;
      this.output = output;
      this.type = type;
      this.source = source2;
      this.metadata = metadata;
    }
    /** Returns true if and only if this track is a video track. */
    isVideoTrack() {
      return this.type === "video";
    }
    /** Returns true if and only if this track is an audio track. */
    isAudioTrack() {
      return this.type === "audio";
    }
    /** Returns true if and only if this track is a subtitle track. */
    isSubtitleTrack() {
      return this.type === "subtitle";
    }
    /**
     * Returns true if and only if this track can be paired with the given other track. Pairability can be set using
     * the {@link BaseTrackMetadata.group} option.
     */
    canBePairedWith(other) {
      if (!(other instanceof _OutputTrack)) {
        throw new TypeError("other must be an OutputTrack.");
      }
      if (this === other) {
        return false;
      }
      const thisGroups = toArray(this.metadata.group);
      const otherGroups = toArray(other.metadata.group);
      for (const aGroup of thisGroups) {
        const pairableInSameGroup = this.type !== other.type && otherGroups.some((bGroup) => aGroup === bGroup);
        if (pairableInSameGroup) {
          return true;
        }
        const pairableAcrossGroups = otherGroups.some((bGroup) => aGroup._pairedGroups.has(bGroup));
        if (pairableAcrossGroups) {
          return true;
        }
      }
      return false;
    }
  };
  var OutputVideoTrack = class extends OutputTrack {
    /** @internal */
    constructor(id, output, source2, metadata) {
      super(id, output, "video", source2, metadata);
    }
  };
  var OutputAudioTrack = class extends OutputTrack {
    /** @internal */
    constructor(id, output, source2, metadata) {
      super(id, output, "audio", source2, metadata);
    }
  };
  var OutputSubtitleTrack = class extends OutputTrack {
    /** @internal */
    constructor(id, output, source2, metadata) {
      super(id, output, "subtitle", source2, metadata);
    }
  };
  var OutputTrackGroup = class _OutputTrackGroup {
    /** Creates a new {@link OutputTrackGroup}. */
    constructor() {
      this._pairedGroups = /* @__PURE__ */ new Set();
    }
    /**
     * Marks this group as being pairable with another group, symmetrically. Output tracks where each track is assigned
     * to one half of a group pairing are then considered pairable.
     *
     * You cannot pair a group with itself.
     */
    pairWith(other) {
      if (!(other instanceof _OutputTrackGroup)) {
        throw new TypeError("other must be an OutputTrackGroup.");
      }
      if (this === other) {
        throw new TypeError("Cannot pair a group with itself.");
      }
      this._pairedGroups.add(other);
      other._pairedGroups.add(this);
    }
  };
  var validateBaseTrackMetadata = (metadata) => {
    if (!metadata || typeof metadata !== "object") {
      throw new TypeError("metadata must be an object.");
    }
    if (metadata.languageCode !== void 0 && !isIso639Dash2LanguageCode(metadata.languageCode)) {
      throw new TypeError("metadata.languageCode, when provided, must be a three-letter, ISO 639-2/T language code.");
    }
    if (metadata.name !== void 0 && typeof metadata.name !== "string") {
      throw new TypeError("metadata.name, when provided, must be a string.");
    }
    if (metadata.disposition !== void 0) {
      validateTrackDisposition(metadata.disposition);
    }
    if (metadata.maximumPacketCount !== void 0 && (!Number.isInteger(metadata.maximumPacketCount) || metadata.maximumPacketCount < 0)) {
      throw new TypeError("metadata.maximumPacketCount, when provided, must be a non-negative integer.");
    }
    if (metadata.bitrate !== void 0 && (!Number.isFinite(metadata.bitrate) || metadata.bitrate < 0)) {
      throw new TypeError("metadata.bitrate, when provided, must be a non-negative number.");
    }
    if (metadata.averageBitrate !== void 0 && (!Number.isFinite(metadata.averageBitrate) || metadata.averageBitrate < 0)) {
      throw new TypeError("metadata.averageBitrate, when provided, must be a non-negative number.");
    }
    if (metadata.group !== void 0 && !(metadata.group instanceof OutputTrackGroup) && (!Array.isArray(metadata.group) || metadata.group.some((group) => !(group instanceof OutputTrackGroup)))) {
      throw new TypeError("metadata.group, when provided, must be an OutputTrackGroup instance or an array of OutputTrackGroup instances.");
    }
  };
  var Output = class extends EventEmitter {
    /**
     * The target to which the root file will be written. Throws when using {@link PathedTarget} with an async callback;
     * prefer the `'target'` event for those cases.
     */
    get target() {
      const errorMessage = "Output.target cannot be used when using PathedTarget with an async callback. Use the 'target' event instead.";
      if (this._rootTargetPromise) {
        throw new TypeError(errorMessage);
      }
      const rootTargetResult = this._getRootTarget();
      if (isThenable(rootTargetResult)) {
        rootTargetResult.catch(() => {
        });
        throw new TypeError(errorMessage);
      }
      return rootTargetResult;
    }
    /**
     * Creates a new instance of {@link Output} which can then be used to create a new media file according to the
     * specified {@link OutputOptions}.
     */
    constructor(options) {
      super();
      this.state = "pending";
      this.defaultTrackGroup = new OutputTrackGroup();
      this.tracks = [];
      this._onFinalize = null;
      this._unfinalizedTargets = /* @__PURE__ */ new Set();
      this._targetsClosed = false;
      this._rootWriterPromise = null;
      this._startPromise = null;
      this._cancelPromise = null;
      this._canceled = promiseWithResolvers();
      this._finalizePromise = null;
      this._mutex = new AsyncMutex();
      this._metadataTags = {};
      this._rootTarget = null;
      this._rootTargetPromise = null;
      this._firstMediaStreamTimestamp = null;
      if (!options || typeof options !== "object") {
        throw new TypeError("options must be an object.");
      }
      if (!(options.format instanceof OutputFormat)) {
        throw new TypeError("options.format must be an OutputFormat.");
      }
      if (!(options.target instanceof Target || options.target instanceof PathedTarget)) {
        throw new TypeError("options.target must be a Target or a PathedTarget.");
      }
      if (options.target instanceof Target) {
        this._rememberTarget(options.target);
      }
      if (options.initTarget !== void 0 && !(options.initTarget instanceof Target) && typeof options.initTarget !== "function") {
        throw new Error("options.initTarget, when provided, must be a Target or a function that returns or resolves to a Target.");
      }
      if (options.onFinalize !== void 0 && typeof options.onFinalize !== "function") {
        throw new TypeError("options.onFinalize, when provided, must be a function.");
      }
      this.format = options.format;
      this._target = options.target;
      this._onFinalize = options.onFinalize ?? null;
      this._initTarget = options.initTarget ?? null;
      if (this._initTarget instanceof Target) {
        this._rememberTarget(this._initTarget);
      }
      this._muxer = options.format._createMuxer(this);
    }
    /** @internal */
    _getTargetValidated(request) {
      assert(this._target instanceof PathedTarget);
      const result = this._target.getTarget(request);
      const handleResult = (result2) => {
        if (!(result2 instanceof Target)) {
          throw new TypeError("getTarget must return a Target.");
        }
        return result2;
      };
      if (isThenable(result)) {
        return result.then(handleResult);
      } else {
        return handleResult(result);
      }
    }
    /** @internal */
    async _getTarget(request) {
      assert(this._target instanceof PathedTarget);
      const target = await this._getTargetValidated(request);
      this._emit("target", { target, request, isRoot: request.isRoot });
      if (this._targetsClosed) {
        await target._close();
        throw new Error(this.state === "canceled" ? "Output has been canceled." : "Output has already been finalized.");
      }
      this._rememberTarget(target);
      return target;
    }
    /** @internal */
    _rememberTarget(target) {
      this._unfinalizedTargets.add(target);
      target.on("finalized", () => this._unfinalizedTargets.delete(target), { once: true });
    }
    /** @internal */
    async _getInitTarget() {
      assert(this._initTarget !== null);
      if (this._initTarget instanceof Target) {
        return this._initTarget;
      }
      const target = await this._initTarget();
      if (!(target instanceof Target)) {
        throw new TypeError("initTarget must return or resolve to a Target.");
      }
      if (this._targetsClosed) {
        await target._close();
      } else {
        this._rememberTarget(target);
      }
      return target;
    }
    /** @internal */
    _hasInitTarget() {
      return this._initTarget !== null;
    }
    /** @internal */
    _getRootTarget() {
      if (this._rootTarget) {
        return this._rootTarget;
      }
      if (this._rootTargetPromise) {
        return this._rootTargetPromise;
      }
      if (this._target instanceof Target) {
        this._emit("target", { target: this._target, request: null, isRoot: true });
        this._rootTarget = this._target;
        return this._target;
      }
      const request = {
        path: this._target.rootPath,
        isRoot: true,
        mimeType: this.format.mimeType
      };
      const result = this._getTargetValidated(request);
      const handleResult = (target) => {
        if (this._targetsClosed) {
          target._close().catch(() => {
          });
        } else {
          this._rememberTarget(target);
        }
        this._emit("target", { target, request, isRoot: true });
        this._rootTarget = target;
        return target;
      };
      if (isThenable(result)) {
        return this._rootTargetPromise = result.then(handleResult);
      } else {
        return handleResult(result);
      }
    }
    /** @internal */
    _getRootWriter(isMonotonic) {
      return this._rootWriterPromise ??= (async () => {
        const target = await this._getRootTarget();
        const writer = new Writer(target, typeof isMonotonic === "boolean" ? isMonotonic : isMonotonic(target));
        writer.start();
        return writer;
      })();
    }
    /** Adds a video track to the output with the given source. Can only be called before the output is started. */
    addVideoTrack(source2, metadata = {}) {
      if (!(source2 instanceof VideoSource)) {
        throw new TypeError("source must be a VideoSource.");
      }
      validateBaseTrackMetadata(metadata);
      if (metadata.rotation !== void 0 && ![0, 90, 180, 270].includes(metadata.rotation)) {
        throw new TypeError(`Invalid video rotation: ${metadata.rotation}. Has to be 0, 90, 180 or 270.`);
      }
      if (metadata.flip !== void 0 && typeof metadata.flip !== "boolean") {
        throw new TypeError("metadata.flip, when provided, must be a boolean.");
      }
      if (metadata.transformationMatrix !== void 0 && (!Array.isArray(metadata.transformationMatrix) || metadata.transformationMatrix.length !== 9 || !metadata.transformationMatrix.every((x) => Number.isFinite(x)))) {
        throw new TypeError("metadata.transformationMatrix, when provided, must be an array of 9 finite numbers.");
      }
      if (metadata.frameRate !== void 0 && (!Number.isFinite(metadata.frameRate) || metadata.frameRate <= 0)) {
        throw new TypeError(`Invalid video frame rate: ${metadata.frameRate}. Must be a positive number.`);
      }
      if (metadata.hasOnlyKeyPackets !== void 0 && typeof metadata.hasOnlyKeyPackets !== "boolean") {
        throw new TypeError("metadata.hasOnlyKeyPackets, when provided, must be a boolean.");
      }
      if (metadata.canBeTransparent !== void 0 && typeof metadata.canBeTransparent !== "boolean") {
        throw new TypeError("metadata.canBeTransparent, when provided, must be a boolean.");
      }
      if (metadata.decoderConfig !== void 0) {
        validateVideoChunkMetadata({ decoderConfig: metadata.decoderConfig }, source2._codec);
      }
      if (metadata.primingPacket !== void 0) {
        if (!(metadata.primingPacket instanceof EncodedPacket)) {
          throw new TypeError("metadata.primingPacket, when provided, must be an EncodedPacket.");
        }
        if (metadata.decoderConfig === void 0) {
          throw new TypeError("metadata.primingPacket can only be provided alongside metadata.decoderConfig.");
        }
      }
      const metadataCopy = { ...metadata };
      metadataCopy.group ??= this.defaultTrackGroup;
      return this._addTrack(new OutputVideoTrack(this.tracks.length + 1, this, source2, metadataCopy));
    }
    /** Adds an audio track to the output with the given source. Can only be called before the output is started. */
    addAudioTrack(source2, metadata = {}) {
      if (!(source2 instanceof AudioSource)) {
        throw new TypeError("source must be an AudioSource.");
      }
      validateBaseTrackMetadata(metadata);
      if (metadata.decoderConfig !== void 0) {
        validateAudioChunkMetadata({ decoderConfig: metadata.decoderConfig }, source2._codec);
      }
      if (metadata.primingPacket !== void 0) {
        if (!(metadata.primingPacket instanceof EncodedPacket)) {
          throw new TypeError("metadata.primingPacket, when provided, must be an EncodedPacket.");
        }
        if (metadata.decoderConfig === void 0) {
          throw new TypeError("metadata.primingPacket can only be provided alongside metadata.decoderConfig.");
        }
      }
      const metadataCopy = { ...metadata };
      metadataCopy.group ??= this.defaultTrackGroup;
      return this._addTrack(new OutputAudioTrack(this.tracks.length + 1, this, source2, metadataCopy));
    }
    /** Adds a subtitle track to the output with the given source. Can only be called before the output is started. */
    addSubtitleTrack(source2, metadata = {}) {
      if (!(source2 instanceof SubtitleSource)) {
        throw new TypeError("source must be a SubtitleSource.");
      }
      validateBaseTrackMetadata(metadata);
      const metadataCopy = { ...metadata };
      metadataCopy.group ??= this.defaultTrackGroup;
      return this._addTrack(new OutputSubtitleTrack(this.tracks.length + 1, this, source2, metadataCopy));
    }
    /**
     * Sets descriptive metadata tags about the media file, such as title, author, date, or cover art. When called
     * multiple times, only the metadata from the last call will be used.
     *
     * Can only be called before the output is started.
     */
    setMetadataTags(tags) {
      validateMetadataTags(tags);
      if (this.state !== "pending") {
        throw new Error("Cannot set metadata tags after output has been started or canceled.");
      }
      this._metadataTags = tags;
    }
    /** @internal */
    _addTrack(track) {
      if (this.state !== "pending") {
        throw new Error("Cannot add track after output has been started or canceled.");
      }
      if (track.source._connectedTrack) {
        throw new Error("Source is already used for a track.");
      }
      const supportedTrackCounts = this.format.getSupportedTrackCounts();
      const presentTracksOfThisType = this.tracks.reduce((count, t) => count + (t.type === track.type ? 1 : 0), 0);
      const maxCount = supportedTrackCounts[track.type].max;
      if (presentTracksOfThisType === maxCount) {
        throw new Error(maxCount === 0 ? `${this.format._name} does not support ${track.type} tracks.` : `${this.format._name} does not support more than ${maxCount} ${track.type} track${maxCount === 1 ? "" : "s"}.`);
      }
      const maxTotalCount = supportedTrackCounts.total.max;
      if (this.tracks.length === maxTotalCount) {
        throw new Error(`${this.format._name} does not support more than ${maxTotalCount} track${maxTotalCount === 1 ? "" : "s"} in total.`);
      }
      if (track.isVideoTrack()) {
        const supportedVideoCodecs = this.format.getSupportedVideoCodecs();
        if (supportedVideoCodecs.length === 0) {
          throw new Error(`${this.format._name} does not support video tracks.` + this.format._codecUnsupportedHint(track.source._codec));
        } else if (!supportedVideoCodecs.includes(track.source._codec)) {
          throw new Error(`Codec '${track.source._codec}' cannot be contained within ${this.format._name}. Supported video codecs are: ${supportedVideoCodecs.map((codec) => `'${codec}'`).join(", ")}.` + this.format._codecUnsupportedHint(track.source._codec));
        }
      } else if (track.isAudioTrack()) {
        const supportedAudioCodecs = this.format.getSupportedAudioCodecs();
        if (supportedAudioCodecs.length === 0) {
          throw new Error(`${this.format._name} does not support audio tracks.` + this.format._codecUnsupportedHint(track.source._codec));
        } else if (!supportedAudioCodecs.includes(track.source._codec)) {
          throw new Error(`Codec '${track.source._codec}' cannot be contained within ${this.format._name}. Supported audio codecs are: ${supportedAudioCodecs.map((codec) => `'${codec}'`).join(", ")}.` + this.format._codecUnsupportedHint(track.source._codec));
        }
      } else if (track.isSubtitleTrack()) {
        const supportedSubtitleCodecs = this.format.getSupportedSubtitleCodecs();
        if (supportedSubtitleCodecs.length === 0) {
          throw new Error(`${this.format._name} does not support subtitle tracks.` + this.format._codecUnsupportedHint(track.source._codec));
        } else if (!supportedSubtitleCodecs.includes(track.source._codec)) {
          throw new Error(`Codec '${track.source._codec}' cannot be contained within ${this.format._name}. Supported subtitle codecs are: ${supportedSubtitleCodecs.map((codec) => `'${codec}'`).join(", ")}.` + this.format._codecUnsupportedHint(track.source._codec));
        }
      }
      this.tracks.push(track);
      track.source._connectedTrack = track;
      return track;
    }
    /**
     * Whether the output has enough tracks (of the correct type) to be started, based on the requirements of the output
     * format.
     */
    hasEnoughTracks() {
      const supportedTrackCounts = this.format.getSupportedTrackCounts();
      for (const trackType of ALL_TRACK_TYPES) {
        const presentTracksOfThisType = this.tracks.reduce((count, track) => count + (track.type === trackType ? 1 : 0), 0);
        const minCount = supportedTrackCounts[trackType].min;
        if (presentTracksOfThisType < minCount) {
          return false;
        }
      }
      const totalMinCount = supportedTrackCounts.total.min;
      if (this.tracks.length < totalMinCount) {
        return false;
      }
      return true;
    }
    /**
     * Starts the creation of the output file. This method should be called after all tracks have been added. Only after
     * the output has started can media samples be added to the tracks.
     *
     * @returns A promise that resolves when the output has successfully started and is ready to receive media samples.
     */
    async start() {
      const supportedTrackCounts = this.format.getSupportedTrackCounts();
      for (const trackType of ALL_TRACK_TYPES) {
        const presentTracksOfThisType = this.tracks.reduce((count, track) => count + (track.type === trackType ? 1 : 0), 0);
        const minCount = supportedTrackCounts[trackType].min;
        if (presentTracksOfThisType < minCount) {
          throw new Error(minCount === supportedTrackCounts[trackType].max ? `${this.format._name} requires exactly ${minCount} ${trackType} track${minCount === 1 ? "" : "s"}.` : `${this.format._name} requires at least ${minCount} ${trackType} track${minCount === 1 ? "" : "s"}.`);
        }
      }
      const totalMinCount = supportedTrackCounts.total.min;
      if (this.tracks.length < totalMinCount) {
        throw new Error(totalMinCount === supportedTrackCounts.total.max ? `${this.format._name} requires exactly ${totalMinCount} track${totalMinCount === 1 ? "" : "s"}.` : `${this.format._name} requires at least ${totalMinCount} track${totalMinCount === 1 ? "" : "s"}.`);
      }
      if (this._cancelPromise || this.state === "canceled") {
        throw new Error("Output has been canceled.");
      }
      if (this._startPromise) {
        Logging._warn("Output has already been started.");
        return this._startPromise;
      }
      return this._startPromise = (async () => {
        this.state = "started";
        const releasePromise = this._mutex.acquire();
        try {
          try {
            await this._muxer.start();
            const promises = this.tracks.map((track) => track.source._start());
            await Promise.all(promises);
          } finally {
            (await releasePromise)();
          }
        } catch (error) {
          await this.cancel();
          throw error;
        }
      })();
    }
    /**
     * Resolves with the full MIME type of the output file, including track codecs.
     *
     * The returned promise will resolve only once the precise codec strings of all tracks are known. If the output is
     * canceled before that, the promise rejects.
     */
    getMimeType() {
      return Promise.race([
        this._muxer.getMimeType(),
        this._canceled.promise.then(() => {
          throw new Error("Output has been canceled.");
        })
      ]);
    }
    /**
     * Cancels the creation of the output file, releasing internal resources like encoders and preventing further
     * samples from being added.
     *
     * @returns A promise that resolves once all internal resources have been released.
     */
    async cancel() {
      if (this._cancelPromise || this.state === "canceled") {
        return this._cancelPromise ?? void 0;
      } else if (this.state === "finalized") {
        Logging._warn("Output has already been finalized.");
        return;
      } else if (this._finalizePromise) {
        return this._finalizePromise.catch(() => {
        });
      }
      return this._cancelPromise = (async () => {
        const release = await this._mutex.acquire();
        try {
          this.state = "canceled";
          this._canceled.resolve();
          const promises = this.tracks.map((x) => x.source._flushOrWaitForOngoingClose(true).catch(() => {
          }));
          await Promise.all(promises);
          this._targetsClosed = true;
          await Promise.all([...this._unfinalizedTargets].map((target) => target._close().catch(() => {
          })));
          this._unfinalizedTargets.clear();
        } finally {
          release();
        }
      })();
    }
    /**
     * Finalizes the output file. This method must be called after all media samples across all tracks have been added.
     * Once the Promise returned by this method completes, the output file is ready.
     */
    async finalize() {
      if (this.state === "pending") {
        throw new Error("Cannot finalize before starting.");
      }
      if (this._cancelPromise || this.state === "canceled") {
        throw new Error("Cannot finalize after canceling.");
      }
      if (this._finalizePromise) {
        Logging._warn("Output has already been finalized.");
        return this._finalizePromise;
      }
      return this._finalizePromise = (async () => {
        const release = await this._mutex.acquire();
        try {
          this.state = "finalizing";
          const promises = this.tracks.map((x) => x.source._flushOrWaitForOngoingClose(false));
          await Promise.all(promises);
          await this._muxer.finalize();
          if (this._rootWriterPromise) {
            const rootWriter = await this._rootWriterPromise;
            if (!rootWriter.finalized) {
              await rootWriter.flush();
              await rootWriter.finalize();
            }
          }
          if (this._onFinalize) {
            await this._onFinalize();
          }
          this.state = "finalized";
        } catch (error) {
          this.state = "canceled";
          this._canceled.resolve();
          throw error;
        } finally {
          this._targetsClosed = true;
          await Promise.all([...this._unfinalizedTargets].map((target) => target._close().catch(() => {
          })));
          this._unfinalizedTargets.clear();
          release();
        }
      })();
    }
  };

  // ../../../node_modules/mediabunny/dist/modules/src/index.js
  /*!
   * Copyright (c) 2026-present, Vanilagy and contributors
   *
   * This Source Code Form is subject to the terms of the Mozilla Public
   * License, v. 2.0. If a copy of the MPL was not distributed with this
   * file, You can obtain one at https://mozilla.org/MPL/2.0/.
   */
  var MEDIABUNNY_LOADED_SYMBOL = /* @__PURE__ */ Symbol.for("mediabunny loaded");
  if (globalThis[MEDIABUNNY_LOADED_SYMBOL]) {
    Logging._error("[WARNING]\nMediabunny was loaded twice. This will likely cause Mediabunny not to work correctly. Check if multiple dependencies are importing different versions of Mediabunny, or if something is being bundled incorrectly.");
  }
  globalThis[MEDIABUNNY_LOADED_SYMBOL] = true;

  // core.mjs
  function choose(dash) {
    const best = (list) => list.sort((a, b) => b.bandwidth - a.bandwidth)[0];
    const videos = (dash?.video || []).filter((t) => Number(t.id) === 80);
    const video = ["avc", "hev", "hvc", "av01"].map((c) => best(videos.filter((t) => t.codecs?.startsWith(c)))).find(Boolean) || best(videos);
    const audio = best((dash?.audio || []).filter((t) => !t.codecs || t.codecs.startsWith("mp4a")));
    return video && audio ? [video, audio] : null;
  }
  function source(track, signal, request) {
    const urls = [track.baseUrl || track.base_url, ...track.backupUrl || track.backup_url || []].filter((s) => {
      try {
        const u = new URL(s);
        return u.protocol === "https:" && /(^|\.)(bilivideo\.com|bilivideo\.cn|akamaized\.net|bilibili\.com)$/.test(u.hostname);
      } catch {
        return false;
      }
    });
    if (!urls.length) throw Error("未找到支持的 HTTPS 视频源");
    let size, index = 0, cache, offset = 0;
    async function range(start, end) {
      for (let i = 0; i < 3; i++) {
        signal.throwIfAborted();
        try {
          let hCleanup = () => {
          };
          const r = await new Promise((resolve, reject) => {
            const fail = () => reject(Error("视频源请求失败，请检查油猴联网权限"));
            const h = request({
              method: "GET",
              url: urls[index],
              anonymous: true,
              redirect: "error",
              responseType: "arraybuffer",
              timeout: 6e4,
              headers: { Range: `bytes=${start}-${end - 1}`, Referer: "https://www.bilibili.com/" },
              onload: resolve,
              onerror: fail,
              ontimeout: fail,
              onabort: fail
            });
            const stop = () => {
              reject(signal.reason);
              h.abort();
            };
            signal.addEventListener("abort", stop, { once: true });
            hCleanup = () => signal.removeEventListener("abort", stop);
          }).finally(() => hCleanup());
          const m = /^content-range:\s*bytes (\d+)-(\d+)\/(\d+)/im.exec(r.responseHeaders);
          if (r.status !== 206 || !m || +m[1] !== start || +m[2] !== end - 1 || size && size !== +m[3] || r.response?.byteLength !== end - start) throw Error(`分块校验失败（HTTP ${r.status}），请刷新后重试`);
          size = +m[3];
          return new Uint8Array(r.response);
        } catch (e) {
          signal.throwIfAborted();
          if (i === 2) throw e;
          index = (index + 1) % urls.length;
        }
      }
    }
    return new CustomSource({
      getSize: async () => {
        if (!size) await range(0, 1);
        return size;
      },
      async read(start, end) {
        const result = new Uint8Array(end - start);
        for (let pos = start; pos < end; ) {
          if (!cache || pos < offset || pos >= offset + cache.length) {
            cache = await range(pos, Math.min(size, pos + 4 * 1024 * 1024));
            offset = pos;
          }
          const bytes2 = cache.subarray(pos - offset, end - offset);
          result.set(bytes2, pos - start);
          pos += bytes2.length;
        }
        return result;
      }
    });
  }
  async function merge(tracks, file, signal, request, progress) {
    const inputs = tracks.map((t) => new Input({ formats: [MP4], source: source(t, signal, request) }));
    try {
      const [v, a] = await Promise.all([inputs[0].getPrimaryVideoTrack(), inputs[1].getPrimaryAudioTrack()]);
      if (!v || !a) throw Error("缺少视频轨或音轨");
      const w = await v.getDisplayWidth(), h = await v.getDisplayHeight();
      if (Math.max(w, h) < 1920 && Math.min(w, h) < 1080) throw Error(`实际仅 ${w}×${h}，已停止`);
      const duration = await v.computeDuration();
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(new WritableStream({ write: (chunk) => file.write(chunk) }), { chunked: true, chunkSize: 4194304 }) });
      const vs = new EncodedVideoPacketSource(await v.getCodec()), as = new EncodedAudioPacketSource(await a.getCodec());
      output.addVideoTrack(vs);
      output.addAudioTrack(as);
      await output.start();
      async function pump(track, dest) {
        let meta = { decoderConfig: await track.getDecoderConfig() }, last3 = -1, count = 0;
        for await (const packet of new EncodedPacketSink(track).packets()) {
          signal.throwIfAborted();
          await dest.add(packet, meta);
          meta = void 0;
          count++;
          const pct = Math.min(99, Math.floor(packet.timestamp / duration * 100));
          if (track === v && pct > last3) {
            last3 = pct;
            progress(`${w}×${h} · ${pct}%`);
          }
        }
        dest.close();
        if (!count) throw Error("音视频数据为空");
      }
      await Promise.all([pump(v, vs), pump(a, as)]);
      signal.throwIfAborted();
      await output.finalize();
      return `${w}×${h}`;
    } finally {
      for (const i of inputs) i.dispose();
    }
  }

  // main.mjs
  var button = document.createElement("button");
  button.style.cssText = "position:fixed;bottom:32px;left:20px;z-index:2147483646;background:#007da5;color:white;padding:10px 16px;border:0;border-radius:6px;cursor:pointer;font:600 14px system-ui;max-width:340px;box-shadow:0 2px 8px #0003";
  document.body.append(button);
  var active;
  var label = (s) => button.textContent = s;
  var key = () => location.pathname + "?p=" + (new URLSearchParams(location.search).get("p") || 1);
  var last2 = key();
  label("下载 1080P");
  setInterval(() => {
    button.hidden = !active && !location.pathname.startsWith("/video/");
    if (!active && last2 !== key()) {
      last2 = key();
      label("下载 1080P");
    }
  }, 750);
  async function api(path, signal) {
    const res = await fetch("https://api.bilibili.com" + path, { credentials: "include", cache: "no-store", signal });
    if (!res.ok) throw Error("B站接口 HTTP " + res.status);
    const json = await res.json();
    if (json.code !== 0) throw Error("B站接口错误 " + json.code);
    return json.data;
  }
  async function resolveVideo(signal) {
    const id = location.pathname.split("/")[2], p = Number(new URLSearchParams(location.search).get("p") || 1);
    const data = await api("/x/web-interface/view?" + new URLSearchParams(/^av\d+$/i.test(id) ? { aid: id.slice(2) } : { bvid: id }), signal);
    const cid = data.pages.find((x) => x.page === p)?.cid;
    if (!cid) throw Error("找不到此分P");
    const state = unsafeWindow.__INITIAL_STATE__;
    if (state?.videoData?.aid === data.aid && state.videoData.pages?.[0]?.cid === cid && p === 1 && performance.getEntriesByType("navigation")[0]?.name.split("?")[0].replace(/\/$/, "") === location.origin + location.pathname.replace(/\/$/, "") && !new URL(performance.getEntriesByType("navigation")[0].name).searchParams.has("p")) {
      const tracks2 = choose(unsafeWindow.__playinfo__?.data?.dash);
      if (tracks2) return tracks2;
    }
    const info = await api("/x/player/playurl?" + new URLSearchParams({ avid: data.aid, cid, qn: 80, fnver: 0, fnval: 16, platform: "pc", otype: "json" }), signal);
    const tracks = choose(info.dash);
    if (!tracks) throw Error("未返回普通 1080P 和 AAC 音轨，请确认登录并刷新视频页");
    return tracks;
  }
  button.onclick = async () => {
    if (active) {
      active.abort();
      return;
    }
    const controller = active = new AbortController(), signal = controller.signal;
    const page = key();
    let file;
    try {
      const title = (document.querySelector("h1")?.innerText || location.pathname.split("/")[2]).replace(/[\\/:*?"<>|]/g, "_").slice(0, 100);
      const handle = await window.showSaveFilePicker({ suggestedName: `${title}-P${Number(new URLSearchParams(location.search).get("p") || 1)}-1080P.mp4`, types: [{ description: "MP4", accept: { "video/mp4": [".mp4"] } }] });
      label("查找 1080P · 取消");
      if (page !== key()) throw Error("视频已切换，请重试");
      const tracks = await resolveVideo(signal);
      if (page !== key()) throw Error("视频已切换，请重试");
      signal.throwIfAborted();
      file = await handle.createWritable();
      const dims = await merge(tracks, file, signal, GM_xmlhttpRequest, (s) => label(s + " · 取消"));
      signal.throwIfAborted();
      button.disabled = true;
      await file.close();
      label("已保存 " + dims);
    } catch (e) {
      const cancelled = signal.aborted || e.name === "AbortError";
      controller.abort();
      if (file) await file.abort().catch(() => {
      });
      label(cancelled ? "下载 1080P" : String(e.message).replace(/https?:\S+/g, "").slice(0, 95) + " · 重试");
    } finally {
      active = null;
      button.disabled = false;
    }
  };
})();
