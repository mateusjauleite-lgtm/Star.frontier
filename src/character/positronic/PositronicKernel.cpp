#include <cmath>
#include <emscripten/emscripten.h>
extern "C" {
EMSCRIPTEN_KEEPALIVE double positronic_movement_delta_x(double axis_x, double axis_y, double speed, double delta_seconds) {
  if (!std::isfinite(axis_x) || !std::isfinite(axis_y) || !std::isfinite(speed) || !std::isfinite(delta_seconds) || speed < 0.0 || delta_seconds < 0.0) return 0.0;
  const double magnitude = std::hypot(axis_x, axis_y);
  return magnitude <= 1e-12 ? 0.0 : axis_x * speed * delta_seconds / std::fmax(1.0, magnitude);
}
EMSCRIPTEN_KEEPALIVE double positronic_movement_delta_z(double axis_x, double axis_y, double speed, double delta_seconds) {
  if (!std::isfinite(axis_x) || !std::isfinite(axis_y) || !std::isfinite(speed) || !std::isfinite(delta_seconds) || speed < 0.0 || delta_seconds < 0.0) return 0.0;
  const double magnitude = std::hypot(axis_x, axis_y);
  return magnitude <= 1e-12 ? 0.0 : -axis_y * speed * delta_seconds / std::fmax(1.0, magnitude);
}
}
