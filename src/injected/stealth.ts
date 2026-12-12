export const { apply } = Reflect;
const { defineProperty, getOwnPropertyDescriptor } = Object;
export { defineProperty };

export const natives = {
  fetch: window.fetch,
  setTimeout: window.setTimeout,
  bind: Function.prototype.bind,
  dispatchEvent: EventTarget.prototype.dispatchEvent,
  portPost: MessagePort.prototype.postMessage,
  stringify: JSON.stringify,
  parse: JSON.parse,
};

const fnToString = Function.prototype.toString;
const sources = new WeakMap<object, string>();

let masked = false;
function maskToString() {
  if (masked) return;
  masked = true;
  const toString = {
    toString(this: unknown) {
      return (typeof this === 'function' && sources.get(this)) || apply(fnToString, this, []);
    },
  }.toString;
  sources.set(toString, apply(fnToString, fnToString, []));
  replace(Function.prototype, 'toString', toString);
}

export function disguise<F extends (...args: never[]) => unknown>(fake: F, real: (...args: never[]) => unknown): F {
  defineProperty(fake, 'name', { value: real.name, configurable: true });
  defineProperty(fake, 'length', { value: real.length, configurable: true });
  sources.set(fake, apply(fnToString, real, []));
  maskToString();
  return fake;
}

export function replace(obj: object, key: PropertyKey, value: unknown) {
  const d = getOwnPropertyDescriptor(obj, key);
  defineProperty(obj, key, d && 'value' in d ? { ...d, value } : { value, writable: true, enumerable: false, configurable: true });
}

export const later = (fn: () => void, ms = 0) => apply(natives.setTimeout, window, [fn, ms]) as number;
export const nativeFetch = (input: RequestInfo | URL, init?: RequestInit) => apply(natives.fetch, window, [input, init]) as Promise<Response>;
export const dispatchLater = (target: EventTarget, event: Event) => later(apply(natives.bind, natives.dispatchEvent, [target, event]) as () => void);
