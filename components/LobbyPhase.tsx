"use client";

import { useState } from "react";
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
import { useGameStore, validatePhaseTransition } from "@/store/gameStore";
import type { Avatar, CrewMember, Personality, Role } from "@/types";
import { BookOpen, GripVertical, Plus, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";

const AVATARS: Avatar[] = ["🧑‍💻", "👩‍💻", "🧑‍🔬", "👩‍🎨", "🧑‍🚀", "👨‍💼", "👩‍🔧", "🤖"];

const ROLES: Array<{ id: Role; label: string; desc: string }> = [
  { id: "frontend", label: "Frontend", desc: "UI, transitions & demo flow" },
  { id: "backend", label: "Backend", desc: "APIs, schema & reliability" },
  { id: "designer", label: "Designer", desc: "UX, polish & visual system" },
  { id: "pm", label: "PM / Lead", desc: "Scope, pitch & B2B strategy" },
  { id: "devops", label: "DevOps", desc: "CI/CD, deploy & uptime" },
  { id: "data", label: "Data / AI", desc: "Analytics, ML & data insights" },
];

const PERSONALITIES: Array<{ id: Personality; label: string }> = [
  { id: "pragmatist", label: "Pragmatist" },
  { id: "perfectionist", label: "Perfectionist" },
  { id: "risk-taker", label: "Risk-Taker" },
  { id: "visionary", label: "Visionary" },
  { id: "cautious", label: "Cautious" },
  { id: "hustler", label: "Hustler" },
];

function DraggableRoleChip({
  role,
  label,
  desc,
  disabled,
}: {
  role: Role;
  label: string;
  desc: string;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `role-${role}`,
    data: { role },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      data-testid={`role-chip-${role}`}
      {...listeners}
      {...attributes}
      className={`flex items-center justify-between rounded border border-card-border bg-zinc-900 px-3 py-2 transition-colors ${
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-grab hover:border-zinc-500 active:cursor-grabbing"
      } ${isDragging ? "opacity-40" : ""}`}
    >
      <div>
        <div className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-zinc-100">
          <GripVertical className="h-3.5 w-3.5 text-zinc-400" />
          <span>{label}</span>
        </div>
        <p className="pl-5 text-[11px] text-zinc-400">{desc}</p>
      </div>
      <span className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
        DRAG
      </span>
    </div>
  );
}

function DroppableMemberCard({
  member,
  isReadOnly,
  onAssignRole,
  onRemove,
}: {
  member: CrewMember;
  isReadOnly: boolean;
  onAssignRole: (memberId: string, role: Role) => void;
  onRemove: (memberId: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: member.id,
    disabled: isReadOnly,
  });

  return (
    <div
      ref={setNodeRef}
      data-testid={`crew-card-${member.name}`}
      className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-all ${
        isOver
          ? "border-accent-amber bg-amber-500/10 ring-1 ring-accent-amber"
          : "border-card-border bg-zinc-950"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-xl">
            {member.avatar}
          </span>
          <div>
            <h3 className="font-mono text-sm font-bold text-zinc-100">
              {member.name}
            </h3>
            <span className="inline-block rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
              {member.personality}
            </span>
          </div>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={() => onRemove(member.id)}
            aria-label={`Remove ${member.name}`}
            title={`Remove ${member.name}`}
            className="rounded p-1.5 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-accent-red"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-zinc-900 pt-2.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          ROLE
        </span>
        {isReadOnly ? (
          <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs font-semibold uppercase text-zinc-200">
            {member.role}
          </span>
        ) : (
          <select
            aria-label={`Role for ${member.name}`}
            value={member.role}
            onChange={(e) => onAssignRole(member.id, e.target.value as Role)}
            className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs uppercase text-zinc-100 focus:border-zinc-400 focus:outline-none"
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

export function LobbyPhase({ isReadOnly }: { isReadOnly: boolean }) {
  const state = useGameStore();
  const { leader, crew, setLeader, addMember, removeMember, assignRole, advancePhase } =
    state;

  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState<Avatar>("🧑‍🚀");
  const [newRole, setNewRole] = useState<Role>("designer");
  const [newPersonality, setNewPersonality] = useState<Personality>("visionary");
  const [formError, setFormError] = useState<string | null>(null);
  const [draggingRole, setDraggingRole] = useState<Role | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor)
  );

  const validation = validatePhaseTransition(state);

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const res = addMember({
      name: newName,
      avatar: newAvatar,
      role: newRole,
      personality: newPersonality,
    });
    if (!res.ok) {
      setFormError(res.error ?? "Unable to add member.");
      return;
    }
    setFormError(null);
    setNewName("");
  };

  const handleDragStart = (event: DragStartEvent) => {
    const role = event.active.data.current?.role as Role | undefined;
    if (role) setDraggingRole(role);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingRole(null);
    if (isReadOnly) return;
    const { active, over } = event;
    if (!over) return;
    const role = active.data.current?.role as Role | undefined;
    if (role && typeof over.id === "string") {
      assignRole(over.id, role);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-6">
        {/* Title Banner */}
        <div className="card flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="label">PHASE 01 // LOBBY</p>
            <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-white">
              Assemble Your Crew
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Set your team leader profile, recruit 3 to 6 hackers, and drag roles onto
              members (or use dropdowns).
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-md border border-card-border bg-zinc-950 px-3 py-2 text-right font-mono">
              <div className="text-[10px] uppercase text-zinc-400">ROSTER</div>
              <div className="text-lg font-bold text-white">({crew.length}/6)</div>
            </div>
          </div>
        </div>

        {/* New Player Quick Briefing */}
        <section
          aria-label="Game overview and steps"
          className="card border-zinc-800 bg-zinc-950/70"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-2.5">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
              <BookOpen className="h-3.5 w-3.5 text-accent-amber" />
              <span>WELCOME TO CODESPRINT — HOW THIS 11-ROUND HACKATHON WORKS</span>
            </div>
            <span className="font-mono text-[11px] text-zinc-400">
              GOAL: SCORE /50 ACROSS 4 METERS + 3 JUDGES (CLICK &ldquo;HOW TO PLAY&rdquo; ABOVE ANYTIME)
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["1. Lobby", "Pick leader & 3–6 crew"],
              ["2. Problem", "Draw challenge (2 rerolls)"],
              ["3. Stack", "Choose 3–6 balanced tools"],
              ["4. Features", "Scope MVP within 24h"],
              ["5. Building", "Survive 4 sprints & polls"],
              ["6. Pitch", "Order 5 story slides"],
              ["7. Judging", "Face 3 judges + Q&A"],
              ["8. Results", "Get /50 score & grade"],
            ].map(([stepTitle, stepDesc]) => (
              <div
                key={stepTitle}
                className="rounded border border-zinc-800/90 bg-card px-2.5 py-2"
              >
                <div className="font-mono text-[11px] font-bold text-accent-amber">
                  {stepTitle}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-300">{stepDesc}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Leader Profile + Add Member Form */}
          <div className="space-y-6 lg:col-span-5">
            {/* Leader Profile */}
            <div className="card space-y-4">
              <div className="flex items-center gap-2 border-b border-card-border pb-3">
                <ShieldCheck className="h-4 w-4 text-accent-amber" />
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  TEAM LEADER PROFILE
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="leader-name"
                    className="label block pb-1.5"
                  >
                    LEADER NAME (MAX 20 CHARS)
                  </label>
                  <input
                    id="leader-name"
                    type="text"
                    maxLength={20}
                    disabled={isReadOnly}
                    value={leader.name}
                    onChange={(e) => setLeader(e.target.value, leader.avatar)}
                    placeholder="e.g. Ada Lovelace"
                    className="w-full rounded-md border border-card-border bg-zinc-950 px-3 py-2 font-mono text-sm text-white placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:opacity-60"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-400">
                    <span>Required to start hackathon</span>
                    <span>{leader.name.length}/20</span>
                  </div>
                </div>

                <div>
                  <span className="label block pb-1.5">LEADER AVATAR</span>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                    {AVATARS.map((av) => (
                      <button
                        key={av}
                        type="button"
                        aria-label={`Select leader avatar ${av}`}
                        disabled={isReadOnly}
                        onClick={() => setLeader(leader.name, av)}
                        className={`flex h-10 items-center justify-center rounded border text-lg transition-colors ${
                          leader.avatar === av
                            ? "border-white bg-zinc-800"
                            : "border-card-border bg-zinc-950 hover:border-zinc-600"
                        } disabled:cursor-not-allowed`}
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Add Crew Member */}
            <form onSubmit={handleAddMember} className="card space-y-4">
              <div className="flex items-center justify-between border-b border-card-border pb-3">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-zinc-400" />
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                    RECRUIT CREW MEMBER
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-zinc-400">
                  MIN 3 / MAX 6
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="member-name" className="label block pb-1.5">
                    MEMBER NAME
                  </label>
                  <input
                    id="member-name"
                    type="text"
                    maxLength={20}
                    disabled={isReadOnly || crew.length >= 6}
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. Sam"
                    className="w-full rounded-md border border-card-border bg-zinc-950 px-3 py-2 font-mono text-sm text-white placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none disabled:opacity-50"
                  />
                </div>

                <div>
                  <span className="label block pb-1.5">AVATAR</span>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                    {AVATARS.map((av) => (
                      <button
                        key={av}
                        type="button"
                        aria-label={`Select crew member avatar ${av}`}
                        disabled={isReadOnly || crew.length >= 6}
                        onClick={() => setNewAvatar(av)}
                        className={`flex h-10 items-center justify-center rounded border text-lg transition-colors ${
                          newAvatar === av
                            ? "border-white bg-zinc-800"
                            : "border-card-border bg-zinc-950 hover:border-zinc-600"
                        }`}
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="member-role" className="label block pb-1.5">
                      STARTING ROLE
                    </label>
                    <select
                      id="member-role"
                      disabled={isReadOnly || crew.length >= 6}
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as Role)}
                      className="w-full rounded-md border border-card-border bg-zinc-950 px-2.5 py-2 font-mono text-xs uppercase text-zinc-100 focus:border-zinc-400 focus:outline-none"
                    >
                      {ROLES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="member-personality"
                      className="label block pb-1.5"
                    >
                      PERSONALITY
                    </label>
                    <select
                      id="member-personality"
                      disabled={isReadOnly || crew.length >= 6}
                      value={newPersonality}
                      onChange={(e) =>
                        setNewPersonality(e.target.value as Personality)
                      }
                      className="w-full rounded-md border border-card-border bg-zinc-950 px-2.5 py-2 font-mono text-xs uppercase text-zinc-100 focus:border-zinc-400 focus:outline-none"
                    >
                      {PERSONALITIES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {formError && (
                  <p className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-400">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isReadOnly || crew.length >= 6}
                  className="btn-secondary flex w-full items-center justify-center gap-2 font-mono text-xs uppercase"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {crew.length >= 6 ? "ROSTER FULL (6/6)" : "ADD TO CREW"}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Draggable Roles + Active Roster */}
          <div className="space-y-6 lg:col-span-7">
            {/* Draggable Role List */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between border-b border-card-border pb-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                  DRAGGABLE ROLES (DROP ONTO A TEAMMATE)
                </h2>
                <span className="font-mono text-[10px] uppercase text-zinc-400">
                  DND-KIT ENABLED
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {ROLES.map((r) => (
                  <DraggableRoleChip
                    key={r.id}
                    role={r.id}
                    label={r.label}
                    desc={r.desc}
                    disabled={isReadOnly}
                  />
                ))}
              </div>
            </div>

            {/* Crew Roster */}
            <div className="card space-y-4">
              <div className="flex items-center justify-between border-b border-card-border pb-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-zinc-400" />
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-100">
                    ACTIVE CREW ROSTER ({crew.length}/6)
                  </h2>
                </div>
                <span
                  className={`font-mono text-[11px] uppercase ${
                    crew.length >= 3 ? "text-accent-green" : "text-accent-amber"
                  }`}
                >
                  {crew.length >= 3 ? "MINIMUM MET" : `NEED ${3 - crew.length} MORE`}
                </span>
              </div>

              {crew.length === 0 ? (
                <div className="rounded border border-dashed border-zinc-800 py-8 text-center font-mono text-xs text-zinc-400">
                  No crew members yet. Add at least 3 members on the left.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {crew.map((member) => (
                    <DroppableMemberCard
                      key={member.id}
                      member={member}
                      isReadOnly={isReadOnly}
                      onAssignRole={assignRole}
                      onRemove={removeMember}
                    />
                  ))}
                </div>
              )}

              {/* Assemble Team Action */}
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
                    disabled={!validation.canAdvance}
                    onClick={advancePhase}
                    className="btn-primary shrink-0 font-mono text-xs uppercase tracking-wider"
                  >
                    ASSEMBLE TEAM →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <DragOverlay>
        {draggingRole ? (
          <div className="rounded border border-accent-amber bg-zinc-900 px-3 py-2 font-mono text-xs font-bold uppercase text-white shadow-lg">
            ROLE: {draggingRole}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
