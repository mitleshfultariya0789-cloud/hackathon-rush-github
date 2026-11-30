"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { slides as allSlides } from "@/data";
import { computeNarrativeScore } from "@/lib/scoring";
import { useGameStore, validatePhaseTransition } from "@/store/gameStore";
import type { PitchSlide } from "@/types";
import { GripVertical, Plus, Presentation, Sparkles, X } from "lucide-react";

const STORYLINE_SLOTS = [
  { index: 0, label: "OPENING", hint: "Hook the judges immediately" },
  { index: 1, label: "SECTION 1", hint: "Introduce core insight" },
  { index: 2, label: "SECTION 2", hint: "Show the product / proof" },
  { index: 3, label: "SECTION 3", hint: "Prove market or tech depth" },
  { index: 4, label: "CLOSING", hint: "Leave a strong call to action" },
];

function DraggableSlideCard({
  slide,
  isPlaced,
  isReadOnly,
  onTapAdd,
}: {
  slide: PitchSlide;
  isPlaced: boolean;
  isReadOnly: boolean;
  onTapAdd: (slideId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `lib-${slide.id}`,
    data: { slideId: slide.id, fromSlot: null },
    disabled: isReadOnly || isPlaced,
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 transition-all ${
        isPlaced
          ? "border-zinc-800 bg-zinc-900/40"
          : isReadOnly
          ? "border-card-border bg-zinc-950"
          : "border-card-border bg-zinc-950 hover:border-zinc-500"
      } ${isDragging ? "opacity-30" : ""}`}
    >
      <div className="flex items-start gap-2.5">
        {!isPlaced && !isReadOnly && (
          <button
            type="button"
            aria-label={`Drag ${slide.title}`}
            {...listeners}
            {...attributes}
            className="mt-0.5 cursor-grab rounded p-0.5 text-zinc-400 hover:text-white active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4 shrink-0" />
          </button>
        )}
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base">{slide.icon}</span>
            <h3 className="font-mono text-xs font-bold uppercase text-white">
              {slide.title}
            </h3>
          </div>
          <p className="mt-1 text-xs leading-snug text-zinc-400">
            {slide.content}
          </p>
        </div>
      </div>

      {!isReadOnly && (
        <button
          type="button"
          disabled={isPlaced}
          onClick={() => onTapAdd(slide.id)}
          className="shrink-0 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[10px] uppercase text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isPlaced ? "IN DECK" : "+ ADD"}
        </button>
      )}
    </div>
  );
}

function StorylineDropSlot({
  slotIndex,
  label,
  hint,
  slide,
  isReadOnly,
  onRemove,
}: {
  slotIndex: number;
  label: string;
  hint: string;
  slide: PitchSlide | null;
  isReadOnly: boolean;
  onRemove: (slotIndex: number) => void;
}) {
  const { isOver, setNodeRef: setDropRef } = useDroppable({
    id: `slot-${slotIndex}`,
    data: { slotIndex },
    disabled: isReadOnly,
  });

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: slide ? `slotdrag-${slotIndex}-${slide.id}` : `empty-${slotIndex}`,
    data: slide ? { slideId: slide.id, fromSlot: slotIndex } : undefined,
    disabled: isReadOnly || !slide,
  });

  return (
    <div
      ref={setDropRef}
      data-testid={`pitch-slot-${slotIndex}`}
      className={`rounded-lg border p-3.5 transition-all ${
        isOver
          ? "border-accent-amber bg-amber-500/10 ring-1 ring-accent-amber"
          : slide
          ? "border-zinc-600 bg-zinc-900"
          : "border-dashed border-zinc-800 bg-zinc-950"
      }`}
    >
      <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
        <span className="font-bold text-zinc-400">
          0{slotIndex + 1} {"//"} {label}
        </span>
        <span className="text-zinc-400">{hint}</span>
      </div>

      {slide ? (
        <div
          ref={setDragRef}
          className={`flex items-center justify-between gap-2 rounded border border-zinc-700 bg-zinc-950 px-3 py-2.5 ${
            isDragging ? "opacity-40" : ""
          }`}
        >
          <div className="flex items-center gap-2.5">
            {!isReadOnly && (
              <button
                type="button"
                aria-label={`Reorder ${slide.title}`}
                {...listeners}
                {...attributes}
                className="cursor-grab rounded p-0.5 text-zinc-400 hover:text-white active:cursor-grabbing"
              >
                <GripVertical className="h-4 w-4 shrink-0" />
              </button>
            )}
            <span className="text-lg">{slide.icon}</span>
            <div>
              <div className="font-mono text-xs font-bold uppercase text-white">
                {slide.title}
              </div>
              <div className="text-[11px] text-zinc-400">{slide.content}</div>
            </div>
          </div>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => onRemove(slotIndex)}
              aria-label={`Remove ${slide.title} from ${label}`}
              title="Remove slide from slot"
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-center gap-1.5 py-3 font-mono text-xs text-zinc-400">
          <Plus className="h-3.5 w-3.5" />
          <span>DROP SLIDE HERE OR TAP + ADD</span>
        </div>
      )}
    </div>
  );
}

export function PitchPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const { pitchOrder, setPitchOrder, submitPitch } = state;
  const [draggingSlideId, setDraggingSlideId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor)
  );

  // Ensure 5 slots always exist
  const slots = useMemo(() => {
    const arr = [...pitchOrder];
    while (arr.length < 5) arr.push("");
    return arr.slice(0, 5);
  }, [pitchOrder]);

  const placedCount = slots.filter(Boolean).length;
  const narrative = useMemo(() => computeNarrativeScore(slots), [slots]);
  const validation = validatePhaseTransition(state);

  const handleTapAdd = (slideId: string) => {
    if (isReadOnly) return;
    const latestOrder = [...useGameStore.getState().pitchOrder];
    while (latestOrder.length < 5) latestOrder.push("");
    const currentSlots = latestOrder.slice(0, 5);
    if (currentSlots.includes(slideId)) return;
    const emptyIdx = currentSlots.findIndex((s) => !s);
    if (emptyIdx === -1) return;
    currentSlots[emptyIdx] = slideId;
    setPitchOrder(currentSlots);
  };

  const handleRemoveSlot = (slotIdx: number) => {
    if (isReadOnly) return;
    const next = [...slots];
    next[slotIdx] = "";
    setPitchOrder(next);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const slideId = event.active.data.current?.slideId as string | undefined;
    if (slideId) setDraggingSlideId(slideId);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingSlideId(null);
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over) return;

    const slideId = active.data.current?.slideId as string | undefined;
    const fromSlot = active.data.current?.fromSlot as number | null | undefined;
    const targetSlot = over.data.current?.slotIndex as number | undefined;

    if (!slideId || targetSlot === undefined) return;

    const next = [...slots];
    if (fromSlot !== null && fromSlot !== undefined) {
      // Swap two storyline slots
      const displaced = next[targetSlot];
      next[targetSlot] = slideId;
      next[fromSlot] = displaced ?? "";
    } else {
      // Dropped from library
      const existingIdx = next.indexOf(slideId);
      if (existingIdx !== -1) next[existingIdx] = "";
      next[targetSlot] = slideId;
    }
    setPitchOrder(next);
  };

  const draggingSlide = draggingSlideId
    ? allSlides.find((s) => s.id === draggingSlideId) ?? null
    : null;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="label">PHASE 06 // PITCH DECK ROUND</p>
            <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
              Craft Your Pitch Narrative
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Drag 5 slides from the library into your storyline positions (or tap
              + ADD on mobile). Order impacts your narrative bonus!
            </p>
          </div>

          <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
            <div className="text-[10px] uppercase text-zinc-400">NARRATIVE</div>
            <div
              className={`text-lg font-bold ${
                narrative.bonus >= 6
                  ? "text-accent-green"
                  : narrative.bonus < 0
                  ? "text-accent-red"
                  : "text-accent-amber"
              }`}
            >
              {narrative.bonus >= 0 ? `+${narrative.bonus}` : narrative.bonus} PTC
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Slide Library */}
          <div className="space-y-4 lg:col-span-5">
            <div className="card space-y-3">
              <div className="flex items-center justify-between border-b border-card-border pb-3">
                <div className="flex items-center gap-2">
                  <Presentation className="h-4 w-4 text-zinc-400" />
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                    SLIDE LIBRARY (8 CARDS)
                  </h2>
                </div>
                <span className="font-mono text-[10px] uppercase text-zinc-400">
                  DRAG OR TAP
                </span>
              </div>

              <div className="space-y-2.5">
                {allSlides.map((slide) => (
                  <DraggableSlideCard
                    key={slide.id}
                    slide={slide}
                    isPlaced={slots.includes(slide.id)}
                    isReadOnly={isReadOnly}
                    onTapAdd={handleTapAdd}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right: Storyline Slots + Live Narrative Feedback */}
          <div className="space-y-6 lg:col-span-7">
            <div className="card space-y-3">
              <div className="flex items-center justify-between border-b border-card-border pb-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  STORYLINE SEQUENCE ({placedCount}/5 SLIDES)
                </h2>
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    narrative.bonus >= 6
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                      : narrative.bonus < 0
                      ? "border-red-500/40 bg-red-500/10 text-red-400"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-400"
                  }`}
                >
                  {narrative.ratingLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                {STORYLINE_SLOTS.map((slotMeta) => {
                  const slideId = slots[slotMeta.index];
                  const slide = slideId
                    ? allSlides.find((s) => s.id === slideId) ?? null
                    : null;
                  return (
                    <StorylineDropSlot
                      key={slotMeta.index}
                      slotIndex={slotMeta.index}
                      label={slotMeta.label}
                      hint={slotMeta.hint}
                      slide={slide}
                      isReadOnly={isReadOnly}
                      onRemove={handleRemoveSlot}
                    />
                  );
                })}
              </div>
            </div>

            {/* Live Narrative Analysis */}
            <div className="card space-y-3">
              <div className="flex items-center gap-2 border-b border-card-border pb-2.5">
                <Sparkles className="h-4 w-4 text-accent-amber" />
                <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  LIVE NARRATIVE EVALUATION
                </h3>
              </div>
              <ul className="space-y-1.5 font-mono text-xs">
                {narrative.notes.map((note, idx) => (
                  <li
                    key={idx}
                    className={
                      note.startsWith("-")
                        ? "text-red-400"
                        : note.startsWith("+")
                        ? "text-emerald-400"
                        : "text-zinc-400"
                    }
                  >
                    {note}
                  </li>
                ))}
              </ul>

              {!isReadOnly && (
                <div className="flex flex-col justify-between gap-3 border-t border-card-border pt-4 sm:flex-row sm:items-center">
                  <p
                    className={`font-mono text-xs ${
                      validation.canAdvance
                        ? "text-accent-green"
                        : "text-accent-amber"
                    }`}
                  >
                    {validation.reason}
                  </p>
                  <button
                    type="button"
                    disabled={placedCount < 5}
                    onClick={submitPitch}
                    className="btn-primary shrink-0 font-mono text-xs uppercase tracking-wider"
                  >
                    SUBMIT PITCH TO JUDGES →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <DragOverlay>
        {draggingSlide ? (
          <div className="rounded border border-white bg-zinc-900 px-3 py-2 font-mono text-xs font-bold uppercase text-white shadow-xl">
            {draggingSlide.icon} {draggingSlide.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
