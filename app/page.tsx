"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";

// انواع داده‌ها
type Material = "Steel" | "Copper" | "PVC";
type Status = "Good" | "Warning" | "Corroded";
type Tool = "Select" | "Pipe" | "Refinery" | "WetZone";

interface Pipe {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  diameter: number;
  material: Material;
  angle: number; // زاویه لوله به درجه
  age: number; // عمر لوله به ثانیه فرضی در شبیه‌ساز
  status: Status;
}

interface Item {
  id: string;
  type: "Refinery" | "WetZone";
  x: number;
  y: number;
}

export default function PipelineSimulation() {
  // ابزارها و تنظیمات ساخت
  const [activeTool, setActiveTool] = useState<Tool>("Select");
  const [pipeDiameter, setPipeDiameter] = useState<number>(12);
  const [pipeMaterial, setPipeMaterial] = useState<Material>("Steel");

  // داده‌های نقشه
  const [pipes, setPipes] = useState<Pipe[]>([]);
  const [items, setItems] = useState<Item[]>([]);

  // مدیریت رسم لوله
  const [drawingStart, setDrawingStart] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  // وضعیت شبیه‌سازی زمان
  const [timeSpeed, setTimeSpeed] = useState<number>(1); // 0 (Stop), 1x, 5x, 10x
  const [selectedPipe, setSelectedPipe] = useState<Pipe | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // محاسبه زاویه بین دو نقطه به درجه
  const calculateAngle = (x1: number, y1: number, x2: number, y2: number) => {
    const dy = y2 - y1;
    const dx = x2 - x1;
    let theta = Math.atan2(dy, dx); // رادیان
    theta *= 180 / Math.PI; // تبدیل به درجه
    if (theta < 0) theta += 360;
    return Math.round(theta);
  };

  // هندل کلیک روی مپ
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    if (activeTool === "Pipe") {
      if (!drawingStart) {
        setDrawingStart({ x, y });
      } else {
        // ثبت لوله نهایی
        const angle = calculateAngle(drawingStart.x, drawingStart.y, x, y);
        const newPipe: Pipe = {
          id: `pipe-${Date.now()}`,
          startX: drawingStart.x,
          startY: drawingStart.y,
          endX: x,
          endY: y,
          diameter: pipeDiameter,
          material: pipeMaterial,
          angle: angle,
          age: 0,
          status: "Good",
        };
        setPipes([...pipes, newPipe]);
        setDrawingStart(null);
      }
    } else if (activeTool === "Refinery" || activeTool === "WetZone") {
      const newItem: Item = {
        id: `item-${Date.now()}`,
        type: activeTool,
        x,
        y,
      };
      setItems([...items, newItem]);
    } else if (activeTool === "Select") {
      // انتخاب لوله برای بررسی وضعیت (پیدا کردن نزدیک‌ترین لوله به کلیک)
      const clickedPipe = pipes.find((p) => {
        const distToStart = Math.hypot(p.startX - x, p.startY - y);
        const distToEnd = Math.hypot(p.endX - x, p.endY - y);
        const midX = (p.startX + p.endX) / 2;
        const midY = (p.startY + p.endY) / 2;
        const distToMid = Math.hypot(midX - x, midY - y);
        return distToStart < 15 || distToEnd < 15 || distToMid < 15;
      });
      if (clickedPipe) setSelectedPipe(clickedPipe);
    }
  };

  //MouseMove برای پیش‌نمایش لوله در حال رسم
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setMousePos({
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    });
  };

  // حلقه شبیه‌سازی گذر زمان و فرسودگی لوله‌ها
  useEffect(() => {
    if (timeSpeed === 0) return;

    const interval = setInterval(() => {
      setPipes((prevPipes) =>
        prevPipes.map((pipe) => {
          // سرعت فرسودگی بر اساس جنس لوله
          let decayFactor = 1;
          if (pipe.material === "Steel") decayFactor = 1.5;
          if (pipe.material === "Copper") decayFactor = 0.8;
          if (pipe.material === "PVC") decayFactor = 0.3;

          // تاثیر قطر (لوله‌های باریک‌تر زودتر آسیب می‌بینند)
          decayFactor += (30 - pipe.diameter) * 0.02;

          // تاثیر نقاط مرطوب مجاور
          const nearWetZone = items.some(
            (item) =>
              item.type === "WetZone" &&
              (Math.hypot(item.x - pipe.startX, item.y - pipe.startY) < 150 ||
                Math.hypot(item.x - pipe.endX, item.y - pipe.endY) < 150),
          );
          if (nearWetZone) decayFactor *= 2; // رطوبت سرعت زنگ‌زدگی را دو برابر می‌کند

          const newAge = pipe.age + timeSpeed * decayFactor;

          // تعیین وضعیت بر اساس سن محاسباتی
          let newStatus: Status = "Good";
          if (newAge > 100 && newAge <= 250) {
            newStatus = pipe.status === "Corroded" ? "Corroded" : "Warning"; // اگر از قبل قرمز شده به زرد برنگردد
          } else if (newAge > 250) {
            newStatus = "Corroded";
          } else {
            newStatus = pipe.status; // حفظ وضعیت فعلی اگر دستی تغییر کرده باشد
          }

          return { ...pipe, age: newAge, status: newStatus };
        }),
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [timeSpeed, items]);

  // رندر کردن کانواس گرافیکی
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // پاک کردن کانواس
    ctx.fillStyle = "#1e293b"; // پس‌زمینه تیره شیک
    ctx.fillRect(0, 0, 1000, 1000);

    // رسم شبکه مپ (Grid)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 0.5;
    for (let i = 0; i < 1000; i += 50) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1000);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1000, i);
      ctx.stroke();
    }

    // رسم نقاط مرطوب و پالایشگاه‌ها
    items.forEach((item) => {
      if (item.type === "WetZone") {
        // هاله رطوبت
        ctx.fillStyle = "rgba(14, 165, 233, 0.15)";
        ctx.beginPath();
        ctx.arc(item.x, item.y, 100, 0, 2 * Math.PI);
        ctx.fill();

        // مرکز نقطه مرطوب
        ctx.fillStyle = "#0ea5e9";
        ctx.beginPath();
        ctx.arc(item.x, item.y, 8, 0, 2 * Math.PI);
        ctx.fill();
      } else if (item.type === "Refinery") {
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(item.x - 15, item.y - 15, 30, 30);
        ctx.fillStyle = "#fff";
        ctx.font = "10px sans-serif";
        ctx.fillText("پالایشگاه", item.x - 20, item.y - 20);
      }
    });

    // رسم لوله‌ها
    pipes.forEach((pipe) => {
      ctx.lineWidth = pipe.diameter;

      // تغییر رنگ بر اساس وضعیت
      if (pipe.status === "Good")
        ctx.strokeStyle = "#22c55e"; // سبز
      else if (pipe.status === "Warning")
        ctx.strokeStyle = "#eab308"; // زرد
      else ctx.strokeStyle = "#ef4444"; // قرمز زنگ‌زده

      // اگر انتخاب شده باشد هایلایت شود
      if (selectedPipe?.id === pipe.id) {
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 10;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.beginPath();
      ctx.moveTo(pipe.startX, pipe.startY);
      ctx.lineTo(pipe.endX, pipe.endY);
      ctx.stroke();
      ctx.shadowBlur = 0; // ریست کردن شدو

      // رسم نقاط اتصال ابتدا و انتها
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(pipe.startX, pipe.startY, 4, 0, 2 * Math.PI);
      ctx.arc(pipe.endX, pipe.endY, 4, 0, 2 * Math.PI);
      ctx.fill();
    });

    // رسم پیش‌نمایش لوله در حال ترسیم
    if (activeTool === "Pipe" && drawingStart) {
      ctx.lineWidth = pipeDiameter;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.beginPath();
      ctx.moveTo(drawingStart.x, drawingStart.y);
      ctx.lineTo(mousePos.x, mousePos.y);
      ctx.stroke();

      // نمایش زنده درجه چرخش فرضی
      const liveAngle = calculateAngle(
        drawingStart.x,
        drawingStart.y,
        mousePos.x,
        mousePos.y,
      );
      ctx.fillStyle = "#ffffff";
      ctx.font = "12px sans-serif";
      ctx.fillText(`${liveAngle}°`, mousePos.x + 10, mousePos.y - 10);
    }
  }, [
    pipes,
    items,
    drawingStart,
    mousePos,
    activeTool,
    pipeDiameter,
    selectedPipe,
  ]);

  // بررسی وضعیت لوله زرد رنگ توسط کاربر
  const handleCheckPipe = (newStatus: "Good" | "Corroded") => {
    if (!selectedPipe) return;
    setPipes(
      pipes.map((p) =>
        p.id === selectedPipe.id
          ? { ...p, status: newStatus, age: newStatus === "Good" ? 0 : 300 } // در صورت خوب بودن سن صفر می‌شود
          : p,
      ),
    );
    setSelectedPipe(null);
  };

  return (
    <div
      className="flex flex-col lg:flex-row h-screen w-full bg-slate-900 text-slate-100 font-sans"
      dir="rtl"
    >
      {/* سایدبار کنترل پنل */}
      <div className="w-full lg:w-96 bg-slate-800 p-6 flex flex-col gap-6 border-l border-slate-700 overflow-y-auto">
        <div>
          <h1 className="text-xl font-bold text-indigo-400 mb-2">
            شبیه‌ساز هوشمند خطوط لوله
          </h1>
          <p className="text-xs text-slate-400">
            طراحی، پایش پایداری و مدیریت زنگ‌زدگی لوله‌ها پالایشگاهی
          </p>
        </div>

        <hr className="border-slate-700" />

        {/* بخش ابزارهای نقشه */}
        <div>
          <label className="block text-sm font-medium mb-2">
            انتخاب ابزار طراحی:
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["Select", "Pipe", "Refinery", "WetZone"] as Tool[]).map(
              (tool) => (
                <button
                  key={tool}
                  onClick={() => {
                    setActiveTool(tool);
                    if (tool !== "Select") setSelectedPipe(null);
                  }}
                  className={`p-2.5 text-sm rounded transition-all font-semibold ${
                    activeTool === tool
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/50"
                      : "bg-slate-700 hover:bg-slate-600 text-slate-300"
                  }`}
                >
                  {tool === "Select" && "🔍 انتخاب / بررسی لوله"}
                  {tool === "Pipe" && "➕ رسم لوله جدید"}
                  {tool === "Refinery" && "🏭 ساخت پالایشگاه"}
                  {tool === "WetZone" && "💧 ایجاد منطقه مرطوب"}
                </button>
              ),
            )}
          </div>
        </div>

        {/* تنظیمات لوله‌کشی */}
        {activeTool === "Pipe" && (
          <div className="bg-slate-850 p-3 rounded-lg border border-slate-700 bg-slate-900/50 flex flex-col gap-3">
            <h3 className="text-xs font-bold text-indigo-400">
              تنظیمات لوله جدید
            </h3>
            <div>
              <label className="block text-xs mb-1">
                قطر لوله ({pipeDiameter} میلی‌متر):
              </label>
              <input
                type="range"
                min="6"
                max="30"
                value={pipeDiameter}
                onChange={(e) => setPipeDiameter(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs mb-1">جنس لوله:</label>
              <select
                value={pipeMaterial}
                onChange={(e) => setPipeMaterial(e.target.value as Material)}
                className="w-full p-1.5 text-xs bg-slate-700 rounded border border-slate-600"
              >
                <option value="Steel">فولاد (سریع‌تر زنگ می‌زند)</option>
                <option value="Copper">مس (مقاومت نسبی بالا)</option>
                <option value="PVC">پلیمر PVC (بسیار مقاوم)</option>
              </select>
            </div>
          </div>
        )}

        {/* مدیریت زمان شبیه‌سازی */}
        <div>
          <label className="block text-sm font-medium mb-2">
            سرعت گذر زمان شبیه‌سازی:
          </label>
          <div className="flex gap-2">
            {[0, 1, 5, 10].map((speed) => (
              <button
                key={speed}
                onClick={() => setTimeSpeed(speed)}
                className={`flex-1 py-1.5 rounded text-xs font-bold ${
                  timeSpeed === speed
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-750 border border-slate-600 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {speed === 0 ? "توقف" : `${speed}x`}
              </button>
            ))}
          </div>
        </div>

        {/* بررسی وضعیت لوله انتخاب شده */}
        {selectedPipe && (
          <div className="p-4 bg-slate-900 rounded-lg border border-amber-500/50 shadow-lg animation-fade-in">
            <h2 className="text-md font-bold text-amber-400 mb-2">
              📋 جزئیات و بازرسی لوله
            </h2>
            <div className="text-xs space-y-1 text-slate-300 mb-4">
              <p>
                **مختصات:** از ({selectedPipe.startX}, {selectedPipe.startY}) تا
                ({selectedPipe.endX}, {selectedPipe.endY})
              </p>
              <p>
                **جنس:** {selectedPipe.material} | **قطر:**{" "}
                {selectedPipe.diameter}mm
              </p>
              <p className="text-amber-300 font-bold">
                **زاویه گردش خط:** {selectedPipe.angle} درجه
              </p>
              <p>
                **وضعیت فعلی:**{" "}
                <span
                  className={`px-1.5 py-0.5 rounded font-bold ${
                    selectedPipe.status === "Good"
                      ? "bg-green-500/20 text-green-400"
                      : selectedPipe.status === "Warning"
                        ? "bg-yellow-500/20 text-yellow-400"
                        : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {selectedPipe.status === "Good" && "سالم و خوب"}
                  {selectedPipe.status === "Warning" &&
                    "نیاز به بررسی (ریسک فرسودگی)"}
                  {selectedPipe.status === "Corroded" && "زنگ‌زده و تخریب‌شده"}
                </span>
              </p>
            </div>

            {selectedPipe.status === "Warning" && (
              <div>
                <p className="text-xs text-slate-400 mb-2">
                  نتیجه تست بازرسی میدانی لوله را تایید کنید:
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleCheckPipe("Good")}
                    className="flex-1 bg-green-600 hover:bg-green-500 text-white text-xs py-2 rounded font-bold"
                  >
                    ✅ کاملاً سالمه (سبز)
                  </button>
                  <button
                    onClick={() => handleCheckPipe("Corroded")}
                    className="flex-1 bg-red-600 hover:bg-red-500 text-white text-xs py-2 rounded font-bold"
                  >
                    ❌ زنگ‌زده است (قرمز)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* راهنمای نقشه */}
        <div className="mt-auto bg-slate-900/40 p-3 rounded text-xs space-y-1.5 text-slate-400">
          <div className="font-bold text-slate-300">
            راهنمای رنگ وضعیت لوله‌ها:
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-green-500 rounded-full inline-block"></span>{" "}
            وضعیت خوب و پایدار
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-yellow-500 rounded-full inline-block"></span>{" "}
            هشدار / نیازمند چک کردن مأمور
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 bg-red-500 rounded-full inline-block"></span>{" "}
            لوله کاملاً زنگ زده و فرسوده
          </div>
        </div>
      </div>

      {/* بخش نمایش مپ ۱۰۰۰ در ۱۰۰۰ با اسکرول بار */}
      <div className="flex-1 bg-slate-950 p-4 flex justify-center items-center overflow-auto">
        <div
          className="relative shadow-2xl border-4 border-slate-800 rounded-lg overflow-hidden"
          style={{ width: "1000px", height: "1000px" }}
        >
          <canvas
            ref={canvasRef}
            width={1000}
            height={1000}
            onClick={handleCanvasClick}
            onMouseMove={handleCanvasMouseMove}
            className={`cursor-crosshair ${activeTool === "Select" ? "cursor-pointer" : ""}`}
          />
        </div>
      </div>
    </div>
  );
}
