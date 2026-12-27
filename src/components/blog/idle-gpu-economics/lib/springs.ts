/** A damped spring. */
export class Spring {
  v = 0;
  to: number;
  constructor(
    public x: number,
    private k: number,
    private c: number,
  ) {
    this.to = x;
  }
  go(to: number) {
    this.to = to;
  }
  step(dt: number) {
    this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt;
    this.x += this.v * dt;
  }
  snap() {
    this.x = this.to;
    this.v = 0;
  }
  get still() {
    return Math.abs(this.to - this.x) < 0.002 && Math.abs(this.v) < 0.01;
  }
}
