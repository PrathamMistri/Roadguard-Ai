import os
import cv2
import numpy as np

def generate_accident_snapshot(accident_id: str, severity: str = "HIGH", confidence: float = 88.5, output_dir: str = "uploads/accidents") -> str:
    """
    Generates a realistic CCTV road accident frame with bounding boxes,
    telemetry overlay, and saves it to output_dir.
    """
    os.makedirs(output_dir, exist_ok=True)
    filepath = os.path.join(output_dir, f"{accident_id}.jpg")
    
    # If already exists, return the path
    if os.path.exists(filepath):
        return f"/uploads/accidents/{accident_id}.jpg"

    # Create synthetic dark roadway frame (width=800, height=450)
    img = np.zeros((450, 800, 3), dtype=np.uint8)
    
    # Road gradient
    for y in range(450):
        # asphalt grey tone
        shade = int(30 + (y / 450.0) * 40)
        img[y, :] = (shade, shade + 2, shade + 5)
    
    # Road markings (dashed white lane dividers)
    cv2.line(img, (400, 0), (400, 450), (180, 180, 180), 3, lineType=cv2.LINE_AA)
    for y in range(20, 450, 60):
        cv2.line(img, (240, y), (240, y + 30), (220, 220, 220), 2, lineType=cv2.LINE_AA)
        cv2.line(img, (560, y), (560, y + 30), (220, 220, 220), 2, lineType=cv2.LINE_AA)
    
    # Road curbs
    cv2.line(img, (80, 0), (80, 450), (60, 150, 220), 4)
    cv2.line(img, (720, 0), (720, 450), (60, 150, 220), 4)

    # Simulated vehicles colliding at center
    # Vehicle 1 (White Sedan)
    cv2.rectangle(img, (310, 180), (410, 270), (200, 200, 205), -1)
    cv2.rectangle(img, (325, 200), (395, 250), (70, 70, 75), -1)
    
    # Vehicle 2 (Dark SUV angled collision)
    pts = np.array([[380, 210], [480, 250], [450, 310], [350, 270]], np.int32)
    cv2.fillPoly(img, [pts], (40, 40, 180))

    # Collision impact spark / debris visualization
    cv2.circle(img, (390, 240), 28, (0, 165, 255), 2)
    cv2.circle(img, (390, 240), 12, (0, 220, 255), -1)

    # YOLO Bounding Box 1 (Red alert box for involved vehicle)
    cv2.rectangle(img, (300, 170), (420, 280), (0, 0, 235), 2)
    cv2.putText(img, "Car #01 [IMPACT] 0.94", (300, 162), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 240), 1, cv2.LINE_AA)

    # YOLO Bounding Box 2
    cv2.rectangle(img, (360, 200), (490, 320), (0, 0, 235), 2)
    cv2.putText(img, "SUV #02 [STATIONARY] 0.92", (360, 335), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 240), 1, cv2.LINE_AA)

    # Background Passing Vehicle (Normal)
    cv2.rectangle(img, (150, 90), (210, 150), (20, 180, 40), 2)
    cv2.putText(img, "Car #03 0.89", (150, 82), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (20, 180, 40), 1, cv2.LINE_AA)

    # Telemetry HUD Overlay
    cv2.rectangle(img, (0, 0), (800, 50), (15, 20, 30), -1)
    cv2.line(img, (0, 50), (800, 50), (40, 55, 80), 1)

    cv2.putText(img, f"ROADGUARD AI CCTV | CAM-MUM-01 | {accident_id}", (15, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (240, 240, 240), 1, cv2.LINE_AA)
    cv2.putText(img, f"INCIDENT: {severity} | AI CONFIDENCE: {confidence:.1f}%", (15, 42), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 120, 255), 1, cv2.LINE_AA)

    status_color = (0, 0, 255) if severity == "CRITICAL" else (0, 165, 255)
    cv2.circle(img, (760, 25), 8, status_color, -1)
    cv2.putText(img, "LIVE", (715, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (220, 220, 220), 1, cv2.LINE_AA)

    # Save
    cv2.imwrite(filepath, img)
    return f"/uploads/accidents/{accident_id}.jpg"
