// Convolve the open/closed signal with a smooth 700 ms ease. A reversal
// adds a new step without resetting the position or velocity in flight.
export class LakeCamera {
  private changes: {at:number, sign:number}[] = [];
  private target = false;
  private settled = 0;
  speed = 0;

  advance(time: number, reading: boolean) {
    if (reading !== this.target) {
      this.target = reading;
      this.changes.push({at:time,sign:reading ? 1 : -1});
    }
    while (this.changes.length && time-this.changes[0]!.at >= .7) {
      this.settled += this.changes.shift()!.sign;
    }
    let position = this.settled;
    this.speed = 0;
    for (const {at,sign} of this.changes) {
      const t = (time-at)/.7;
      position += sign*t*t*(3-2*t);
      this.speed += sign*6*t*(1-t)/.7;
    }
    return position;
  }
}
