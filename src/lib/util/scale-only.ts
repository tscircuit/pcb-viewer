import type { Matrix } from "transformation-matrix"

const UNIFORM_SCALE_TOLERANCE = 1e-6

export const scaleOnly = (mat: Matrix, value = 1) => {
  const scaleX = Math.hypot(mat.a, mat.b)
  const scaleY = Math.hypot(mat.c, mat.d)
  if (
    Math.abs(scaleX - scaleY) >
    UNIFORM_SCALE_TOLERANCE * Math.max(1, scaleX, scaleY)
  )
    throw new Error("Cannot scale non-uniformly")
  return value * scaleX
}
