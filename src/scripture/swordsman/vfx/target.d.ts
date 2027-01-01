export interface TargetSize {
  cell: string
  width: number
  fireX: number
  fireY: number
  fireSize: number
}
export interface Target {
  label: string
  sheet: string
  preview: number
  small: TargetSize
  large: TargetSize
  tint: number
  edge: number
  bob: number
  tilt: number
  chips: string[]
}
export declare const defaultTarget: Target
