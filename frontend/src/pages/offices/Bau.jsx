
import { useState, useEffect, useMemo } from "react";
import Navbar from "../../navbar/Navbar.jsx";
import { createAppointment } from "../../services/appointments.js";
import "../../styles/Login.css";
import "../../styles/hsu.css";
import "../../styles/bau.css";
import { BookOpen, Shirt, GraduationCap } from "lucide-react";

const sizes = ["S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];

let globalUniformPrices = [];

const getLivePriceFor = (dbNameKey, staticFallback) => {
  const match = globalUniformPrices.find(
    (p) =>
      String(p.name).toLowerCase().trim() ===
      String(dbNameKey).toLowerCase().trim()
  );

  return match ? parseFloat(match.fee) || 0.00 : staticFallback;
};

const shirtChart = {
  columns: ["Shoulder", "Chest", "Length"],
  measurements: {
    S: ["16", "19", "26.5"],
    M: ["17", "20", "27.5"],
    L: ["18", "21", "28.5"],
    XL: ["19", "22", "29.5"],
    "2XL": ["20", "23", "30.5"],
    "3XL": ["21", "24", "31.5"],
    "4XL": ["22", "25", "32.5"],
    "5XL": ["23", "26", "33.5"],
  },
};

const menPolo = {
  get price() {
    return getLivePriceFor("Male Polo", 515.00);
  },
  image: "polo_men.png",
  columns: ["Shoulder", "Chest", "Length"],
  measurements: {
    S: ["16", "38", "27"],
    M: ["17", "40", "28"],
    L: ["18", "42", "29"],
    XL: ["19", "44", "30"],
    "2XL": ["20", "46", "31"],
    "3XL": ["21", "48", "32"],
    "4XL": ["22", "50", "33"],
    "5XL": ["23", "52", "34"],
  },
};

const menPants = {
  get price() {
    return getLivePriceFor("Male Pants", 530.00);
  },
  image: "pants_men.png",
  columns: ["Waist", "Hips", "Length"],
  measurements: {
    S: ["28", "32", "38"],
    M: ["30", "34", "39"],
    L: ["32", "36", "40"],
    XL: ["34", "38", "41"],
    "2XL": ["36", "40", "42"],
    "3XL": ["38", "42", "43"],
    "4XL": ["40", "44", "44"],
    "5XL": ["42", "46", "45"],
  },
};

const womenBlouse = {
  get price() {
    return getLivePriceFor("Female Blouse", 525.00);
  },
  image: "blouse_women.png",
  columns: ["Shoulder", "Breast", "Hips", "Length"],
  measurements: {
    S: ["14", "34", "34", "23"],
    M: ["15", "36", "36", "24"],
    L: ["16", "38", "38", "25"],
    XL: ["17", "40", "40", "26"],
    "2XL": ["18", "42", "42", "27"],
    "3XL": ["19", "44", "44", "28"],
    "4XL": ["20", "46", "46", "29"],
    "5XL": ["21", "48", "48", "30"],
  },
};

const womenPants = {
  get price() {
    return getLivePriceFor("Female Pants", 510.00);
  },
  image: "pants_women.png",
  columns: ["Waist", "Hips", "Length"],
  measurements: {
    S: ["28", "32", "38"],
    M: ["30", "34", "39"],
    L: ["32", "36", "40"],
    XL: ["34", "38", "41"],
    "2XL": ["36", "40", "42"],
    "3XL": ["38", "42", "43"],
    "4XL": ["40", "44", "44"],
    "5XL": ["42", "46", "45"],
  },
};

const womenSkirt = {
  get price() {
    return getLivePriceFor("Female Skirt", 425.00);
  },
  image: "skirt_women.png",
  columns: ["Waist", "Length"],
  measurements: {
    S: ["28", "24"],
    M: ["30", "25"],
    L: ["32", "26"],
    XL: ["34", "27"],
    "2XL": ["36", "28"],
    "3XL": ["38", "28"],
    "4XL": ["40", "28"],
    "5XL": ["42", "28"],
  },
};

const peShirt = {
  get price() {
    return getLivePriceFor("PE T-Shirt", 355.00);
  },
  image: "pe_shirt.png",
  ...shirtChart,
};

const pePants = {
  get price() {
    return getLivePriceFor("PE Pants", 450.00);
  },
  image: "pe_pants.png",
  columns: ["Waist", "Length"],
  measurements: {
    S: ["27-28", "38"],
    M: ["29-30", "39"],
    L: ["31-32", "40"],
    XL: ["33-34", "41"],
    "2XL": ["35-36", "42"],
    "3XL": ["37-38", "43"],
    "4XL": ["39-40", "44"],
    "5XL": ["41-42", "45"],
  },
};

const nstpShirt = {
  get price() {
    return getLivePriceFor("NSTP Shirt", 355.00);
  },
  image: "nstp_shirt.png",
  ...shirtChart,
};

const schoolUniformItems = {
  Male: {
    Polo: menPolo,
    Pants: menPants,
  },
  Female: {
    Blouse: womenBlouse,
    Pants: womenPants,
    Skirt: womenSkirt,
  },
};

const peUniformItems = {
  "T-Shirt": peShirt,
  Pants: pePants,
};

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function ClothingCard({ title, product, selectedSize, onSelectSize, optional }) {
  return (
    <div className={`bau-clothing-card ${selectedSize ? "bau-clothing-card-selected" : ""}`}>
      <div className="bau-clothing-image">
        <img
          src={`${import.meta.env.BASE_URL}uniforms/${product.image}`}
          alt={title}
        />
      </div>

      <div className="bau-clothing-title">
        <h3>{title}</h3>
        <strong>₱{product.price.toFixed(2)}</strong>
      </div>

      <label className="bau-size-field">
        <span>{optional ? "Size (optional)" : "Size *"}</span>

        <select
          value={selectedSize}
          onChange={(event) => onSelectSize(event.target.value)}
        >
          <option value="">
            {optional ? "None / select a size" : "Select a size"}
          </option>

          {sizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>

      <table className="bau-size-table">
        <caption>Size measurements</caption>

        <thead>
          <tr>
            <th scope="col">Size</th>
            {product.columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {sizes.map((size) => (
            <tr
              key={size}
              className={selectedSize === size ? "selected" : ""}
            >
              <th scope="row">{size}</th>

              {product.measurements[size].map((value, index) => (
                <td key={product.columns[index]}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PickupCalendar({
  selectedDate,
  selectedTime,
  onSelectDate,
  onSelectTime,
  appointmentsRows,
  timeSlots,
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [visibleMonth, setVisibleMonth] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const days = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  function changeMonth(amount) {
    setVisibleMonth(new Date(year, month + amount, 1));
  }

  const selectedDateLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "Select a date";

  return (
    <section className="hsu-panel hsu-schedule-panel bau-pickup-section">
      <div className="hsu-panel-heading">
        <h2>2 · Pick a date and time</h2>
        <p>
          Select an available pickup date and time grouped in 30-minute
          intervals.
        </p>
      </div>

      <div className="hsu-schedule-content">
        <div className="hsu-calendar-column">
          <div className="hsu-calendar">
            <div className="hsu-calendar-header">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                disabled={
                  year === today.getFullYear() &&
                  month === today.getMonth()
                }
                aria-label="Previous month"
              >
                ‹
              </button>

              <h3>
                {visibleMonth.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h3>

              <button
                type="button"
                onClick={() => changeMonth(1)}
                aria-label="Next month"
              >
                ›
              </button>
            </div>

            <div className="hsu-weekdays">
              {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
                <span key={`${day}-${index}`}>{day}</span>
              ))}
            </div>

            <div className="hsu-calendar-days">
              {days.map((day, index) => {
                if (!day) {
                  return <span key={`empty-${index}`} />;
                }

                const date = new Date(year, month, day);
                date.setHours(0, 0, 0, 0);

                const dateKey = formatDate(date);
                const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                const disabled = date < today || isWeekend;

                return (
                  <button
                    key={day}
                    type="button"
                    disabled={disabled}
                    className={selectedDate === dateKey ? "selected" : ""}
                    onClick={() => {
                      onSelectDate(dateKey);
                      onSelectTime("");
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="hsu-time-column">
          <h3>{selectedDateLabel}</h3>

          <div
            className="hsu-time-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "8px",
              maxHeight: "300px",
              overflowY: "auto",
            }}
          >
                       {timeSlots.map((slot) => {
              const activeBookingsCount = appointmentsRows
                ? appointmentsRows.filter((r) => {
                    const rowTime = String(r.time || r.time_slot || "").toLowerCase().trim().replace(/^0/, "");
                    const slotTime = String(slot.time).toLowerCase().trim().replace(/^0/, "");
                    
                    const cleanRowDate = String(r.date || r.appointment_date || "").split("T")[0].trim();
                    const cleanTargetDate = String(selectedDate).split("T")[0].trim();
                    
                    return (
                      cleanRowDate === cleanTargetDate &&
                      rowTime === slotTime &&
                      !["Cancelled", "cancelled"].includes(r.status)
                    );
                  }).length
                : 0;

              const balanceRemaining = Math.max(0, slot.capacity - activeBookingsCount);
              const isClosed = slot.closed === 1 || slot.closed === true;
              const isFull = balanceRemaining === 0 || isClosed;

              return (
                <button
                  type="button"
                  key={slot.time}
                  disabled={!selectedDate || isFull}
                  className={`${selectedTime === slot.time ? "selected" : ""} ${isFull ? "slot-full-disabled" : ""}`}
                  onClick={() => onSelectTime(slot.time)}
                  style={
                    isFull
                      ? {
                          opacity: 0.5,
                          backgroundColor: "#e2e8f0",
                          color: "#94a3b8",
                          cursor: "not-allowed",
                          border: "1px solid #cbd5e1",
                        }
                      : {}
                  }
                >
                  {slot.time}

                  {isClosed ? (
                    <span style={{ color: "#6b7280", fontSize: "11px" }}> · Closed</span>
                  ) : isFull ? (
                    <span style={{ color: "#94a3b8", fontSize: "11px", fontWeight: "700" }}> · Full</span>
                  ) : (
                    <span style={{ color: "#059669", fontSize: "11px" }}> · {balanceRemaining} slots</span>
                  )}
                </button>
              );
            })}
          </div>

          {!selectedTime && (
            <p className="hsu-selection-hint">
              Please select an appointment time.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Bau() {
  const [category, setCategory] = useState("");
  const [selectedBook, setSelectedBook] = useState("");
  const [gender, setGender] = useState("");
  const [schoolSelections, setSchoolSelections] = useState({});
  const [peSelections, setPeSelections] = useState({});
  const [nstpSize, setNstpSize] = useState("");
  const [sablayDepartment, setSablayDepartment] = useState("");
  const [sablaySize, setSablaySize] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [message, setMessage] = useState("");
  const [liveBooks, setLiveBooks] = useState([]);
  const [liveUniformPrices, setLiveUniformPrices] = useState([]);
  const [appointmentsRows, setAppointmentsRows] = useState([]);

  // Dynamic Table Target State Hook
  const [timeSlots, setTimeSlots] = useState([]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/services/10/sub-services")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          const formatted = data.map((b) => {
            const parts = String(b.name).split(/[\s—\-:.]+/);
            const extractedCode =
              parts && parts[0] ? parts[0].trim() : String(b.id);

            let extractedTitle = b.name;
            const codeIndex = String(b.name).indexOf(extractedCode);

            if (codeIndex !== -1) {
              extractedTitle = String(b.name)
                .substring(codeIndex + extractedCode.length)
                .replace(/^[\s—\-:.]+/, "")
                .trim();
            }

            return {
              id: b.id,
              code: extractedCode,
              title: extractedTitle,
              price: parseFloat(b.fee) || 0.00,
              available: b.available,
            };
          });

          setLiveBooks(
            formatted.filter(
              (b) => b.available === 1 || b.available === true
            )
          );
        }
      })
      .catch((err) =>
        console.error("Database books fetch failed:", err)
      );
  }, []);

  useEffect(() => {
    if (category === "Uniform") {
      fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/services/11/sub-services")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setLiveUniformPrices(data);
            globalUniformPrices = data;
          }
        })
        .catch((err) =>
          console.error("Failed to load live uniform prices:", err)
        );
    }
  }, [category]);

    useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/appointments/BAU")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAppointmentsRows(data);
        }
      })
      .catch((err) =>
        console.error("Dynamic student slot tracker error:", err)
      );
  }, [selectedDate]);


  // Synchronizes full operational 8 AM - 5 PM slot matrices directly from database tables
  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/slots/BAU")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setTimeSlots(data);
        }
      })
      .catch((err) =>
        console.error("Database slots load crash:", err)
      );
  }, []);

  const selectedBookDetails = liveBooks.find(
    (book) => book.code === selectedBook
  );

  const calculatedFee = useMemo(() => {
    if (category === "Books") {
      return selectedBookDetails ? selectedBookDetails.price : 0.00;
    }

    if (category === "Uniform") {
      let totalUniformCost = 0.00;

      Object.keys(schoolSelections).forEach((item) => {
        if (schoolSelections[item]) {
          const typeKey = `${gender} ${item}`;

          const match = liveUniformPrices.find(
            (p) =>
              String(p.name).toLowerCase().trim() ===
              typeKey.toLowerCase().trim()
          );

          if (match) {
            totalUniformCost += parseFloat(match.fee) || 0.00;
          }
        }
      });

      Object.keys(peSelections).forEach((item) => {
        if (peSelections[item]) {
          const typeKey = `PE ${item}`;

          const match = liveUniformPrices.find(
            (p) =>
              String(p.name).toLowerCase().trim() ===
              typeKey.toLowerCase().trim()
          );

          if (match) {
            totalUniformCost += parseFloat(match.fee) || 0.00;
          }
        }
      });

      if (nstpSize) {
        const match = liveUniformPrices.find(
          (p) =>
            String(p.name).toLowerCase().trim() === "nstp shirt"
        );

        if (match) {
          totalUniformCost += parseFloat(match.fee) || 0.00;
        }
      }

      return totalUniformCost;
    }

    return 0.00;
  }, [
    category,
    selectedBook,
    liveBooks,
    schoolSelections,
    peSelections,
    nstpSize,
    gender,
    liveUniformPrices,
  ]);

  function resetSchedule() {
    setSelectedDate("");
    setSelectedTime("");
  }

  function backToServices() {
    setCategory("");
    setSelectedBook("");
    setGender("");
    setSchoolSelections({});
    setPeSelections({});
    setNstpSize("");
    setSablayDepartment("");
    setSablaySize("");
    setMessage("");
    resetSchedule();
  }

  function handleCategoryChange(selectedCategory) {
    setCategory(selectedCategory);
    setSelectedBook("");
    setGender("");
    setSchoolSelections({});
    setPeSelections({});
    setNstpSize("");
    setSablayDepartment("");
    setSablaySize("");
    setMessage("");
    resetSchedule();
  }

  function handleGenderChange(option) {
    setGender(option);
    setSchoolSelections({});
    setPeSelections({});
    setNstpSize("");
    setMessage("");
    resetSchedule();
  }

  function handleClothingSize(section, item, size) {
    const updateSelections =
      section === "school" ? setSchoolSelections : setPeSelections;

    updateSelections((previous) => ({
      ...previous,
      [item]: size,
    }));

    setMessage("");
  }

   async function handleGenerateTicket() {
    if (category === "Books" && !selectedBookDetails) {
      setMessage("Please select a book first.");
      return;
    }

    if (category === "Uniform") {
      if (!gender) {
        setMessage("Please select Male or Female first.");
        return;
      }
      const hasAnyItem =
        Object.values(schoolSelections).some(Boolean) ||
        Object.values(peSelections).some(Boolean) ||
        Boolean(nstpSize);
      if (!hasAnyItem) {
        setMessage("Please select a size for at least one uniform item.");
        return;
      }
    }

    if (category === "Sablay") {
      if (!sablayDepartment) {
        setMessage("Please select your department.");
        return;
      }
      if (!sablaySize) {
        setMessage("Please select your Sablay size.");
        return;
      }
    }

    if (!selectedDate || !selectedTime) {
      setMessage("Please choose a pickup date and time.");
      return;
    }

    try {
      setMessage("Checking slot capacity thresholds...");
      
      const countRes = await fetch(`http://localhost:5000/api/appointments/count?officeCode=BAU&date=${selectedDate}&time=${encodeURIComponent(selectedTime)}`);
      const countData = await countRes.json();
      
      const currentSlotConfig = timeSlots.find(s => String(s.time).toLowerCase().trim() === String(selectedTime).toLowerCase().trim());
      const maxCapacityAllowed = currentSlotConfig ? currentSlotConfig.capacity : 12;

      if (countData.count >= maxCapacityAllowed) {
        setMessage("Selected slot is full. Please choose another date or time.");
        return;
      }

      setMessage("Saving transaction to database...");

      // FIXED: Dynamically compiles all chosen uniform sizes into a single clean string block for the database row cell
         let dynamicUniformString = "Uniforms";
      if (category === "Uniform") {
        const schoolItems = Object.entries(schoolSelections).filter(([_, size]) => size).map(([item, size]) => `${item === "Pants" ? `${gender} Pants` : item}: ${size}`).join(", ");
        const peItems = Object.entries(peSelections).filter(([_, size]) => size).map(([item, size]) => `${item === "T-Shirt" ? "PE T-Shirt" : "PE Pants"}: ${size}`).join(", ");
        const nstpItem = nstpSize && nstpSize.trim() !== "" ? `NSTP: ${nstpSize}` : "";
        
        dynamicUniformString = [schoolItems, peItems, nstpItem].filter(Boolean).join(" | ");
      }

      const chosenBookTitle = selectedBookDetails ? selectedBookDetails.title : "Books";
      const sablayService = `Sablay - ${sablayDepartment} - ${sablaySize}`;
      const serviceName = category === "Books" ? chosenBookTitle : category === "Uniform" ? dynamicUniformString : sablayService;

      const totalCostText = category === "Books" ? String(selectedBookDetails.price) : category === "Sablay" ? "0.00" : String(calculatedFee.toFixed(2));
      const activeStudentNumber = localStorage.getItem("studentNumber") || "";
      const activeProfileName = localStorage.getItem("profileName") || "";

      const appointment = await createAppointment({
        officeCode: "BAU",
        service: serviceName,
        date: selectedDate,
        time: selectedTime,
        studentNumber: activeStudentNumber,
        profileName: activeProfileName,
        student: { name: activeProfileName, program: activeStudentNumber },
        feeText: totalCostText,
        details: category === "Books" ? { type: "book", ...selectedBookDetails } : category === "Uniform" ? { type: "uniform", gender, schoolSelections, peSelections, nstpSize } : { type: "sablay", department: sablayDepartment, size: sablaySize }
      });

      window.location.href = `/ticket?id=${encodeURIComponent(appointment.id)}&service=${encodeURIComponent(serviceName)}&price=${encodeURIComponent(totalCostText)}`;
    } catch (err) {
      setMessage("Failed to log entry: " + err.message);
    }
  }



  const selectedDateLabel = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "Select a date";

  return (
    <div className="site-shell">
      <Navbar />

      <main className="bau-main">
        <header className="bau-page-heading">
          <p className="bau-eyebrow">RTU CAMPUS SERVICES</p>
          <h1>Business Affairs Unit (BAU)</h1>
          <p>
            Browse and select products and services offered by the Business
            Affairs Unit.
          </p>
        </header>

        <div className="bau-step-heading">
          <button
            type="button"
            className="bau-back-button"
            onClick={
              category
                ? backToServices
                : () => {
                    window.location.href = "/home";
                  }
            }
            aria-label={category ? "Back to services" : "Back to home"}
          >
            ‹
          </button>

          <h2>{category || "Select a service"}</h2>
        </div>

        {!category && (
          <section className="bau-panel">
            <div className="bau-panel-heading">
              <h2>Available Services</h2>
              <p>Choose the product or service you need to continue.</p>
            </div>

            <div className="bau-category-grid">
              {[
                {
                  name: "Books",
                  description: "Browse available books and their prices.",
                  icon: <BookOpen size={20} strokeWidth={1.8} />,
                },
                {
                  name: "Uniform",
                  description: "Choose your school and PE uniform sizes.",
                  icon: <Shirt size={20} strokeWidth={1.8} />,
                },
                {
                  name: "Sablay",
                  description: "Choose your department and Sablay size.",
                  icon: <GraduationCap size={20} strokeWidth={1.8} />,
                },
              ].map((item) => (
                <button
                  type="button"
                  key={item.name}
                  className="bau-category-card"
                  onClick={() => handleCategoryChange(item.name)}
                >
                  <span className="bau-category-icon" aria-hidden="true">
                    {item.icon}
                  </span>

                  <span className="bau-category-copy">
                    <strong>{item.name}</strong>
                    <small>{item.description}</small>
                  </span>

                  <span className="bau-category-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {category === "Books" && (
          <>
            <section className="bau-panel">
              <div className="bau-panel-heading">
                <h2>1 · Your details</h2>
                <p>Please select the book you want to purchase.</p>
              </div>

              <label className="bau-field">
                <span>Select a Book *</span>

                <select
                  value={selectedBook}
                  onChange={(event) => {
                    setSelectedBook(event.target.value);
                    setMessage("");
                  }}
                >
                  <option value="">-- Choose a book --</option>

                  {liveBooks.map((book) => (
                    <option key={book.code} value={book.code}>
                      {book.title}
                    </option>
                  ))}
                </select>
              </label>

              {selectedBookDetails && (
                <div className="bau-book-details">
                  <span className="bau-detail-label">SELECTED BOOK</span>
                  <h3>{selectedBookDetails.title}</h3>

                  <div className="bau-detail-row">
                    <span>Book Code</span>
                    <strong>{selectedBookDetails.code}</strong>
                  </div>

                  <div className="bau-detail-row">
                    <span>Price</span>
                    <strong className="bau-price">
                      ₱{selectedBookDetails.price.toFixed(2)}
                    </strong>
                  </div>
                </div>
              )}
            </section>

            <PickupCalendar
              selectedDate={selectedDate}
              selectedTime={selectedTime}
              onSelectDate={setSelectedDate}
              onSelectTime={setSelectedTime}
              appointmentsRows={appointmentsRows}
              timeSlots={timeSlots}
            />
          </>
        )}

        {category === "Uniform" && (
          <>
            <section className="bau-panel">
              <div className="bau-panel-heading">
                <h2>1 · Your details</h2>
                <p>
                  Choose your gender, then pick a size only for the items you
                  need. You can order just one item.
                </p>
              </div>

              <div className="bau-form-field">
                <span>Gender *</span>

                <div className="bau-gender-options">
                  {["Male", "Female"].map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={`bau-gender-button ${gender === option ? "active" : ""}`}
                      aria-pressed={gender === option}
                      onClick={() => handleGenderChange(option)}
                    >
                      <span className="bau-radio-dot" />
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              {gender && (
                <div className="bau-uniform-grid">
                  <div className="bau-uniform-panel">
                    <div className="bau-uniform-panel-heading">
                      <h3>School Uniform</h3>
                      <p>
                        {gender === "Male"
                          ? "Choose your Polo and Pants sizes."
                          : "Choose your Blouse, Pants, and Skirt sizes."}
                      </p>
                    </div>

                    <div className="bau-clothing-grid">
                      {Object.entries(schoolUniformItems[gender]).map(
                        ([item, product]) => (
                          <ClothingCard
                            key={item}
                            title={item}
                            product={product}
                            optional
                            selectedSize={schoolSelections[item] || ""}
                            onSelectSize={(size) =>
                              handleClothingSize("school", item, size)
                            }
                          />
                        )
                      )}
                    </div>
                  </div>

                  <div className="bau-uniform-panel">
                    <div className="bau-uniform-panel-heading">
                      <h3>PE Uniform</h3>
                      <p>Choose your PE T-Shirt and Pants sizes.</p>
                    </div>

                    <div className="bau-clothing-grid">
                      {Object.entries(peUniformItems).map(
                        ([item, product]) => (
                          <ClothingCard
                            key={item}
                            title={item}
                            product={product}
                            optional
                            selectedSize={peSelections[item] || ""}
                            onSelectSize={(size) =>
                              handleClothingSize("pe", item, size)
                            }
                          />
                        )
                      )}
                    </div>
                  </div>

                  <div className="bau-uniform-panel">
                    <div className="bau-uniform-panel-heading">
                      <h3>NSTP Shirt</h3>
                      <p>
                        Optional. Choose a size if you need an NSTP shirt.
                      </p>
                    </div>

                    <div className="bau-clothing-grid">
                      <ClothingCard
                        title="NSTP Shirt"
                        product={nstpShirt}
                        selectedSize={nstpSize}
                        optional
                        onSelectSize={(size) => {
                          setNstpSize(size);
                          setMessage("");
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            {gender && (
              <PickupCalendar
                selectedDate={selectedDate}
                selectedTime={selectedTime}
                onSelectDate={setSelectedDate}
                onSelectTime={setSelectedTime}
                appointmentsRows={appointmentsRows}
                timeSlots={timeSlots}
              />
            )}
          </>
        )}

        {category === "Sablay" && (
          <>
            <section className="bau-panel">
              <div className="bau-panel-heading">
                <h2>1 · Sablay Order Details</h2>
                <p>
                  Select your department and the Sablay size that matches
                  your height and body frame.
                </p>
              </div>

              <div className="bau-sablay-card">
                <div className="bau-sablay-image">
                  <img
                    src={`${import.meta.env.BASE_URL}uniforms/sablay.png`}
                    alt="RTU Sablay"
                  />
                </div>

                <div className="bau-sablay-details">
                  <h3>RTU Sablay</h3>

                  <p className="bau-sablay-description">
                    Official university Sablay for graduation ceremonies.
                  </p>

                  <label className="bau-field">
                    <span>Select Your Department *</span>

                    <select
                      value={sablayDepartment}
                      onChange={(event) => {
                        setSablayDepartment(event.target.value);
                        setMessage("");
                      }}
                    >
                      <option value="">-- Choose your department --</option>

                      <option value="College of Arts and Sciences (CAS)">
                        College of Arts and Sciences (CAS)
                      </option>

                      <option value="College of Business, Entrepreneurship, and Accountancy (CBEA)">
                        College of Business, Entrepreneurship, and Accountancy
                        (CBEA)
                      </option>

                      <option value="College of Education (CEd)">
                        College of Education (CEd)
                      </option>

                      <option value="College of Engineering (CENG)">
                        College of Engineering (CENG)
                      </option>

                      <option value="Institute of Computer Studies (ICS)">
                        Institute of Computer Studies (ICS)
                      </option>
                    </select>
                  </label>

                  <div className="bau-sablay-size-section">
                    <span className="bau-sablay-label">
                      Choose Sablay Size *
                    </span>

                    <div className="bau-sablay-size-options">
                      <button
                        type="button"
                        className={`bau-sablay-size-button ${
                          sablaySize === "Regular" ? "active" : ""
                        }`}
                        aria-pressed={sablaySize === "Regular"}
                        onClick={() => {
                          setSablaySize("Regular");
                          setMessage("");
                        }}
                      >
                        <strong>Regular</strong>
                        <span>8 inches × 66 inches</span>
                        <small>
                          Height: 5'2"–5'6"
                          <br />
                          Body frame: Small–2XL
                        </small>
                      </button>

                      <button
                        type="button"
                        className={`bau-sablay-size-button ${
                          sablaySize === "Lengthy" ? "active" : ""
                        }`}
                        aria-pressed={sablaySize === "Lengthy"}
                        onClick={() => {
                          setSablaySize("Lengthy");
                          setMessage("");
                        }}
                      >
                        <strong>Lengthy</strong>
                        <span>8 inches × 74 inches</span>
                        <small>
                          Height: 5'7"–6'0"
                          <br />
                          Body frame: 3XL or above
                        </small>
                      </button>
                    </div>
                  </div>

                  <div className="bau-sablay-price">
                    <span>Price</span>
                    <strong>₱0.00</strong>
                  </div>
                </div>
              </div>
            </section>

            <PickupCalendar
              selectedDate={selectedDate}
              selectedTime={selectedTime}
              onSelectDate={setSelectedDate}
              onSelectTime={setSelectedTime}
              appointmentsRows={appointmentsRows}
              timeSlots={timeSlots}
            />
          </>
        )}

        {(category === "Books" ||
          category === "Uniform" ||
          category === "Sablay") && (
          <section className="bau-action-section">
            <div className="bau-total-sticky">
              <span>Total Price: </span>
              <strong>₱{calculatedFee.toFixed(2)}</strong>
            </div>

            <button
              type="button"
              className="bau-primary-button"
              onClick={handleGenerateTicket}
            >
              Generate Ticket
            </button>

            {message && (
              <p className="bau-message" role="status">
                {message}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

