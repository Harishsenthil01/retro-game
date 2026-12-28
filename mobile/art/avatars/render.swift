// Runs studio.metal on the graphics chip: swift render.swift <jobs.json> <folder>. One raw picture (RGB, 8 bit) per job; make.mjs turns them into files.
import Foundation
import Metal
struct Job: Decodable { let id: String; let scene: [Float]; let n: [Int32]; let prims: [Float]; let balls: [Float] }
struct Work: Decodable { let size: Int; let passes: Int; let jobs: [Job] }
let args = CommandLine.arguments
let work = try JSONDecoder().decode(Work.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let here = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let device = MTLCreateSystemDefaultDevice()!
let library = try device.makeLibrary(source: String(contentsOf: here.appendingPathComponent("studio.metal"), encoding: .utf8), options: nil)
let pipe = try device.makeComputePipelineState(function: library.makeFunction(name: "render")!)
let queue = device.makeCommandQueue()!
let N = work.size
let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: N, height: N, mipmapped: false)
d.usage = [.shaderRead, .shaderWrite]; d.storageMode = .shared
let tex = device.makeTexture(descriptor: d)!
func film(_ x: Float) -> Float { let v = max(0, x * 0.70), t = min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); return t <= 0.0031308 ? 12.92 * t : 1.055 * pow(t, 1 / 2.4) - 0.055 } // bright parts roll off softly, then sRGB
for job in work.jobs {
  let began = Date()
  var u = [UInt8](); job.scene.withUnsafeBytes { u += $0 }; job.n.withUnsafeBytes { u += $0 }
  let prims = device.makeBuffer(bytes: job.prims, length: max(80, job.prims.count * 4))!, balls = device.makeBuffer(bytes: job.balls, length: max(16, job.balls.count * 4))!
  for p in 0..<work.passes {
    let c = queue.makeCommandBuffer()!, e = c.makeComputeCommandEncoder()!
    e.setComputePipelineState(pipe); e.setTexture(tex, index: 0); e.setBytes(u, length: u.count, index: 0); e.setBuffer(prims, offset: 0, index: 1); e.setBuffer(balls, offset: 0, index: 2)
    var pass = UInt32(p); e.setBytes(&pass, length: 4, index: 3)
    e.dispatchThreads(MTLSize(width: N, height: N, depth: 1), threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1)); e.endEncoding(); c.commit(); c.waitUntilCompleted()
    if let error = c.error { print(job.id, "failed:", error.localizedDescription); exit(1) }
  }
  var px = [Float](repeating: 0, count: N * N * 4)
  tex.getBytes(&px, bytesPerRow: N * 16, from: MTLRegionMake2D(0, 0, N, N), mipmapLevel: 0)
  var out = Data(count: N * N * 3)
  out.withUnsafeMutableBytes { (o: UnsafeMutableRawBufferPointer) in for i in 0..<(N * N) { let w = max(1, px[i * 4 + 3]); let c = (0..<3).map { film(px[i * 4 + $0] / w) }, grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; for k in 0..<3 { o[i * 3 + k] = UInt8(max(0, min(255, (grey + (c[k] - grey) * 1.12) * 255 + 0.5))) } } }
  try out.write(to: URL(fileURLWithPath: args[2]).appendingPathComponent(job.id + ".rgb"))
  print(job.id, String(format: "%.1fs", Date().timeIntervalSince(began)))
}
