/**
 * Simple 1D Kalman Filter implementation
 * Can be used for X and Y coordinates independently.
 */
export class KalmanFilter {
  public R: number; // Measurement noise covariance (higher = more smoothing, slower response)
  public Q: number; // Process noise covariance (higher = faster response, less smoothing)
  private A: number; // State transition
  private B: number; // Control input
  private C: number; // Measurement matrix
  private cov: number; // Estimation error covariance
  private x: number; // Estimated value

  constructor(R: number = 0.01, Q: number = 0.1, A: number = 1, B: number = 0, C: number = 1) {
    this.R = R;
    this.Q = Q;
    this.A = A;
    this.B = B;
    this.C = C;
    this.cov = NaN;
    this.x = NaN;
  }

  /**
   * Filters a measurement
   * @param z The measurement value
   * @param u The control input (optional, usually 0 for tracking)
   * @returns The filtered value
   */
  filter(z: number, u: number = 0): number {
    if (isNaN(this.x)) {
      // Initialize
      this.x = (1 / this.C) * z;
      this.cov = (1 / this.C) * this.R * (1 / this.C);
    } else {
      // Predict
      const predX = (this.A * this.x) + (this.B * u);
      const predCov = ((this.A * this.cov) * this.A) + this.Q;

      // Update
      // Kalman Gain
      const K = predCov * this.C * (1 / ((this.C * predCov * this.C) + this.R));
      
      // State correction
      this.x = predX + K * (z - (this.C * predX));
      
      // Covariance correction
      this.cov = predCov - (K * this.C * predCov);
    }
    return this.x;
  }
  
  /**
   * Reset the filter
   */
  reset() {
    this.x = NaN;
    this.cov = NaN;
  }
}
