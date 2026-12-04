import os
import cv2
import numpy as np


def ensure_sample_accident_video(output_path: str = "uploads/videos/sample_accident_highway.mp4") -> str:
    """
    Generates a realistic synthetic highway CCTV collision video (.mp4) for testing
    the AI OpenCV vehicle tracking and multi-signal accident detection pipeline.
    """
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    if os.path.exists(output_path) and os.path.getsize(output_path) > 50_000:
        return output_path

    width, height = 760, 428
    fps = 24.0
    total_frames = 168  # 7 seconds

    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

    # Build static roadway background
    bg = np.zeros((height, width, 3), dtype=np.uint8)
    bg[:, :] = (28, 34, 42)  # dark asphalt base

    # Road shoulders & greenery strips
    cv2.rectangle(bg, (0, 0), (width, 58), (22, 42, 28), -1)
    cv2.rectangle(bg, (0, height - 58), (width, height), (22, 42, 28), -1)

    # Highway edge lines
    cv2.line(bg, (0, 62), (width, 62), (70, 180, 230), 3)
    cv2.line(bg, (0, height - 62), (width, height - 62), (70, 180, 230), 3)

    # Center median double yellow lines
    cv2.line(bg, (0, height // 2 - 4), (width, height // 2 - 4), (40, 180, 230), 2)
    cv2.line(bg, (0, height // 2 + 4), (width, height // 2 + 4), (40, 180, 230), 2)

    # Dashed lane dividers
    for x in range(15, width, 65):
        cv2.line(bg, (x, 136), (x + 35, 136), (200, 205, 210), 2)
        cv2.line(bg, (x, 292), (x + 35, 292), (200, 205, 210), 2)

    def draw_car(frame, cx, cy, w, h, body_color, angle_deg=0.0):
        # Create local patch and rotate if angled
        rect = ((cx, cy), (w, h), angle_deg)
        box = cv2.boxPoints(rect).astype(np.int32)
        cv2.fillPoly(frame, [box], body_color)
        cv2.polylines(frame, [box], True, (220, 225, 230), 1, cv2.LINE_AA)
        # Windshield patch
        wind_rect = ((cx + w * 0.08 * np.cos(np.radians(angle_deg)), cy + w * 0.08 * np.sin(np.radians(angle_deg))), (w * 0.45, h * 0.72), angle_deg)
        wbox = cv2.boxPoints(wind_rect).astype(np.int32)
        cv2.fillPoly(frame, [wbox], (35, 42, 52))

    # Collision occurs at frame 65 (~2.7s) around x=390, y=170
    crash_frame = 65
    crash_x, crash_y = 390, 170

    for f in range(total_frames):
        frame = bg.copy()

        # Subtle highway camera grain
        noise = np.random.randint(-3, 4, (height, width, 3), dtype=np.int16)
        frame = np.clip(frame.astype(np.int16) + noise, 0, 255).astype(np.uint8)

        # Car 1: White sedan moving right in upper-middle lane, hits crash point & stops
        if f < crash_frame:
            c1_x = 90 + (crash_x - 30 - 90) * (f / crash_frame)
            c1_y = 172
            c1_ang = 0.0
        else:
            # Slight post-impact recoil then stop
            recoil = min(1.0, (f - crash_frame) / 8.0)
            c1_x = (crash_x - 30) + 12 * recoil
            c1_y = 172 - 8 * recoil
            c1_ang = -14.0 * recoil
        draw_car(frame, c1_x, c1_y, 74, 38, (225, 230, 235), c1_ang)

        # Car 2: Red SUV moving fast from right to left in lower-middle lane, swerves across center into Car 1
        if f < crash_frame:
            t = f / crash_frame
            c2_x = 690 - (690 - (crash_x + 25)) * t
            # Swerves upward into Car 1's lane in the second half before crash
            swerve = max(0.0, (t - 0.45) / 0.55)
            c2_y = 252 - (252 - 182) * (swerve ** 1.3)
            c2_ang = 26.0 * swerve
        else:
            recoil = min(1.0, (f - crash_frame) / 8.0)
            c2_x = (crash_x + 25) - 10 * recoil
            c2_y = 182 + 6 * recoil
            c2_ang = 32.0 + 12.0 * recoil
        draw_car(frame, c2_x, c2_y, 82, 42, (45, 55, 210), c2_ang)

        # Car 3: Normal passing blue car in bottom lane (never crashes)
        c3_x = (40 + f * 5.5) % (width + 120) - 60
        draw_car(frame, c3_x, 330, 72, 36, (215, 130, 45), 0.0)

        # Car 4: Normal passing silver truck in top lane
        c4_x = (width - ((f * 4.2) % (width + 160))) + 40
        draw_car(frame, c4_x, 98, 110, 46, (165, 172, 180), 0.0)

        # Impact flash / hazard lights / debris after crash_frame
        if crash_frame <= f < crash_frame + 10:
            radius = int(12 + (f - crash_frame) * 4)
            cv2.circle(frame, (crash_x, crash_y), radius, (0, 200, 255), 3)
            cv2.circle(frame, (crash_x, crash_y), max(4, radius // 2), (0, 245, 255), -1)
        if f >= crash_frame:
            # Hazard blinkers on stationary collided vehicles
            if (f // 6) % 2 == 0:
                cv2.circle(frame, (int(c1_x - 30), int(c1_y - 14)), 5, (0, 180, 255), -1)
                cv2.circle(frame, (int(c2_x + 30), int(c2_y + 14)), 5, (0, 180, 255), -1)

        # Camera timestamp overlay
        ts_sec = f / fps
        cv2.putText(
            frame,
            f"CAM-WEH-01 | REC 00:00:{ts_sec:05.2f}",
            (16, height - 18),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (200, 210, 220),
            1,
            cv2.LINE_AA,
        )

        writer.write(frame)

    writer.release()
    return output_path
