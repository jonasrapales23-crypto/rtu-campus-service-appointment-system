import { useCallback, useState, useEffect } from "react";

const key = (time) => String(time ?? "").trim().toUpperCase().replace(/\s+/g, " ");

const minutes = (time) => {
  const m = String(time).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return 0;
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(m[2]);
};

const isCancelled = (row) => /^cancel+ed$/i.test(String(row.status ?? "").trim());

function countBookings(rows, date) {
  const counts = {};
  rows.forEach((row) => {
    if (row.date !== date || row.type === "Walk-in" || /^cancel+ed$/i.test(String(row.status ?? ""))) return;
    
    let rawTime = String(row.time || row.time_slot || "").trim();
    let displayLabel = rawTime;

    // Converts "08:30:00" or "13:30:00" formats to clean "8:30 AM" or "1:30 PM" strings
    if (/^\d{2}:\d{2}/.test(rawTime)) {
      const parts = rawTime.split(":");
      let hours = parseInt(parts[0], 10);
      const mins = parts[1];
      const period = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
      displayLabel = `${hours}:${mins} ${period}`;
    }

    const normalizedTimeStr = displayLabel.toUpperCase().replace(/\s+/g, " ");
    counts[normalizedTimeStr] = (counts[normalizedTimeStr] || 0) + 1;
  });
  return counts;
}


export default function useDailySlots({ rows, selectedDate, officeName = "BAU" }) {
  const [dbTemplate, setDbTemplate] = useState([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Sync Master Configuration Data Matrix from MySQL records
  useEffect(() => {
    fetch(`http://localhost:5000/api/slots/${officeName}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setDbTemplate(data);
        }
      })
      .catch((err) => console.error("Failed to fetch slots from DB:", err));
  }, [officeName, refreshTrigger]);

  const slotsFor = useCallback((date) => {
    const weekend = [0, 6].includes(new Date(`${date}T00:00:00`).getDay());
    const base = dbTemplate.map(({ time, capacity, closed }) => ({ 
      time, 
      capacity, 
      closed: closed || weekend 
    }));
    
    const counts = countBookings(rows, date);
    
    return base.map((s) => {
  // Normalizes the slot time lookup parameter matching database row text
  const normalizedSlotKey = String(s.time).trim().toUpperCase().replace(/\s+/g, " ");
  const liveBookedCount = counts[normalizedSlotKey] || 0;
  
  return {
    ...s,
    booked: liveBookedCount,
    left: Math.max(0, s.capacity - liveBookedCount)
  };
});

  }, [dbTemplate, rows]);

  const slots = slotsFor(selectedDate);

  // Writes directly to your live database slots table rows
  const setSlots = async (updater) => {
    const next = typeof updater === "function" ? updater(slots) : updater;
    const sorted = next.sort((a, b) => minutes(a.time) - minutes(b.time));

    try {
      // Find what changed and update the database row
      for (let slotItem of sorted) {
        await fetch(`http://localhost:5000/api/slots/${officeName}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            time: slotItem.time,
            capacity: slotItem.capacity,
            closed: slotItem.closed
          })
        });
      }
      // Instantly trigger re-fetch to keep state synchronized
      setRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error("Failed to commit slot mutations to backend:", err);
    }
  };

  const dayStatus = (date) => {
    const list = slotsFor(date);
    const usable = list.filter((s) => !s.closed && s.capacity > 0);
    if (!usable.length) return "closed";
    return usable.every((s) => s.booked >= s.capacity) ? "full" : "open";
  };

  return { slots, setSlots, dayStatus };
}
