/**
 * Semaphore — จำกัดจำนวนงานที่ทำพร้อมกัน
 * ป้องกัน CPU/Memory overload ช่วง peak hour
 */

class Semaphore {
  private current = 0;
  private queue: (() => void)[] = [];

  constructor(private max: number) {}

  /**
   * รอจนได้ slot ว่าง (FIFO order)
   */
  async acquire(): Promise<void> {
    if (this.current < this.max) {
      this.current++;
      return;
    }
    // ถ้าเต็ม → รอในคิว
    await new Promise<void>((resolve) => this.queue.push(resolve));
  }

  /**
   * ปล่อย slot ให้คนถัดไป
   */
  release(): void {
    this.current--;
    if (this.queue.length > 0) {
      this.current++;
      const next = this.queue.shift();
      if (next) next();
    }
  }

  /** จำนวนที่กำลังทำอยู่ */
  get activeCount(): number {
    return this.current;
  }

  /** จำนวนที่รอคิว */
  get waitingCount(): number {
    return this.queue.length;
  }
}

// สูงสุด 25 บิลประมวลผลพร้อมกัน (สมดุลปลอดภัยกับ DB Pool 25 ท่อ ไม่เสี่ยง DB RAM OOM)
// รองรับการปรับค่าผ่าน Environment Variable BET_SEMAPHORE_MAX (ค่าเริ่มต้น 25)
export const betSemaphore = new Semaphore(parseInt(process.env.BET_SEMAPHORE_MAX || "25"));
