export interface Poolable {
  active: boolean;
}

export class ObjectPool<T extends Poolable> {
  private readonly factory: () => T;
  private readonly items: T[] = [];

  constructor(factory: () => T, initialSize = 60) {
    this.factory = factory;
    for (let i = 0; i < initialSize; i++) {
      const obj = factory();
      obj.active = false;
      this.items.push(obj);
    }
  }

  spawn(initFn: (item: T) => void): T {
    let obj: T | undefined;
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) {
        obj = this.items[i];
        break;
      }
    }
    if (!obj) {
      obj = this.factory();
      this.items.push(obj);
    }
    obj.active = true;
    initFn(obj);
    return obj;
  }

  forEachActive(fn: (item: T) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active) {
        fn(this.items[i]);
      }
    }
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }
}
