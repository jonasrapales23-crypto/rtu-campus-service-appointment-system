
import { formatDate, parseDateKey } from "./dates.js";

// Draws the ticket on a canvas and downloads it as a PNG.
export function downloadTicketImage(appointment) {
  const details = appointment.details;
  const detailLines = [];

  if (details?.type === "book") {
    detailLines.push(
      "Selected Book:",
      details.title,
      `Book Code: ${details.code}`,
      `Price: PHP ${Number(details.price).toFixed(2)}`
    );
  }

  if (details?.type === "uniform") {
    detailLines.push("Uniform Details:");

    if (details.gender) {
      detailLines.push(`Gender: ${details.gender}`);
    }

    const schoolEntries = Object.entries(details.schoolSelections || {});
    if (schoolEntries.length > 0) {
      detailLines.push("School Uniform:");
      schoolEntries.forEach(([item, size]) => detailLines.push(`${item}: ${size}`));
    }

    const peEntries = Object.entries(details.peSelections || {});
    if (peEntries.length > 0) {
      detailLines.push("PE Uniform:");
      peEntries.forEach(([item, size]) => detailLines.push(`${item}: ${size}`));
    }
  }

  const lines = [
    `${appointment.officeCode} · Queue ${String(appointment.queue).padStart(3, "0")} · ${appointment.service}`,
    `${appointment.student.name} · ${appointment.student.program}`,
    `${formatDate(parseDateKey(appointment.date))} · ${appointment.time}`,
  ];

  if (appointment.receiverName) {
    lines.push(`Receiver: ${appointment.receiverName} (representative)`);
  }

  const allLines = [...lines, ...detailLines];

  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = Math.max(420, 270 + allLines.length * 28 + 90);

  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#2442c5";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  ctx.setLineDash([]);

  ctx.textAlign = "center";
  ctx.fillStyle = "#52617a";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("RTU-CCSAS · Control number", 360, 56);

  ctx.fillStyle = "#102b57";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillText(appointment.controlNumber, 360, 108);

  let currentY = 165;

  ctx.fillStyle = "#102b57";
  ctx.font = "18px system-ui, sans-serif";

  lines.forEach((line) => {
    ctx.fillText(line, 360, currentY);
    currentY += 30;
  });

  if (detailLines.length > 0) {
    currentY += 8;
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillText(detailLines[0], 360, currentY);
    currentY += 28;

    ctx.font = "16px system-ui, sans-serif";

    detailLines.slice(1).forEach((line) => {
      ctx.fillText(line, 360, currentY);
      currentY += 27;
    });
  }

  currentY += 12;

  ctx.fillStyle = "#102b57";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillText(`Fee: ${appointment.feeText}`, 360, currentY);

  currentY += 30;

  ctx.fillStyle = "#52617a";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(
    "Bring your valid ID and show this ticket at the office.",
    360,
    currentY
  );

  const link = document.createElement("a");
  link.download = `ticket-${appointment.controlNumber}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
