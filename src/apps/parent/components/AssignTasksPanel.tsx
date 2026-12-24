import { FormEvent, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Coins, Plus, RotateCcw, Trash2, XCircle } from 'lucide-react';
import {
  AGE_GROUP_LABELS,
  AssignedTask,
  AssignedTaskPriority,
  AssignedTaskStatus,
  ChildProfile,
  MISSION_CATEGORIES,
  Mission,
  MissionCategory,
  ProofType,
} from '../../../types/gigglego';
import { assignedTaskFormSchema } from '../../../lib/validation';

interface AssignTasksPanelProps {
  child: ChildProfile;
  missions: Mission[];
  assignedTasks: AssignedTask[];
  onAssign: (input: {
    missionId: string;
    title: string;
    category: MissionCategory;
    description: string;
    voicePrompt?: string;
    rewardCoins: number;
    estimatedMinutes: number;
    proofType: ProofType;
    dueDate: string;
    priority: AssignedTaskPriority;
    parentNote: string;
  }) => Promise<void>;
  onUpdateStatus: (assignmentId: string, status: AssignedTaskStatus) => Promise<void>;
  onDelete: (assignmentId: string) => Promise<void>;
  onJumpToApprovals: () => void;
}

function defaultTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function AssignTasksPanel({
  child,
  missions,
  assignedTasks,
  onAssign,
  onUpdateStatus,
  onDelete,
  onJumpToApprovals,
}: AssignTasksPanelProps) {
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [selectedMissionId, setSelectedMissionId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MissionCategory>('Personal responsibility');
  const [description, setDescription] = useState('');
  const [rewardCoins, setRewardCoins] = useState(30);
  const [estimatedMinutes, setEstimatedMinutes] = useState(20);
  const [proofType, setProofType] = useState<ProofType>('PARENT_CONFIRM');
  const [dueDate, setDueDate] = useState(defaultTodayIso());
  const [priority, setPriority] = useState<AssignedTaskPriority>('TODAY');
  const [parentNote, setParentNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ageMissions = useMemo(
    () => missions.filter((m) => m.active && m.ageGroups.includes(child.ageGroup)),
    [missions, child.ageGroup],
  );

  const applyMissionTemplate = (mission: Mission) => {
    setSelectedMissionId(mission.missionId);
    setTitle(mission.title);
    setCategory(mission.category);
    setDescription(mission.description);
    setRewardCoins(mission.rewardCoins);
    setEstimatedMinutes(mission.estimatedMinutes);
    setProofType(mission.proofType);
    setFormError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = assignedTaskFormSchema.safeParse({
      title,
      category,
      description,
      rewardCoins,
      estimatedMinutes,
      proofType,
      dueDate,
      priority,
      parentNote,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message || 'Check your task details.');
      return;
    }
    setSubmitting(true);
    try {
      const selected = ageMissions.find((m) => m.missionId === selectedMissionId);
      await onAssign({
        missionId: mode === 'catalog' && selected ? selected.missionId : 'custom',
        title: parsed.data.title,
        category: parsed.data.category,
        description: parsed.data.description,
        voicePrompt: selected?.voicePrompt,
        rewardCoins: parsed.data.rewardCoins,
        estimatedMinutes: parsed.data.estimatedMinutes,
        proofType: parsed.data.proofType,
        dueDate: parsed.data.dueDate,
        priority: parsed.data.priority,
        parentNote: parsed.data.parentNote,
      });
      setTitle('');
      setDescription('');
      setParentNote('');
      setSelectedMissionId('');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = assignedTasks.filter((t) => t.status === 'ASSIGNED').length;
  const submittedCount = assignedTasks.filter((t) => t.status === 'SUBMITTED').length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Allotted to {child.name}</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Waiting for review</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1 text-amber-700">{submittedCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Completed & approved</p>
          <p className="font-display text-2xl font-bold tabular-nums mt-1 text-emerald-700">
            {assignedTasks.filter((t) => t.status === 'APPROVED').length}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Allotment Form */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Allot a task to {child.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{AGE_GROUP_LABELS[child.ageGroup]}</p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setMode('catalog')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                From catalog
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('custom');
                  setSelectedMissionId('');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'custom' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Custom task
              </button>
            </div>
          </div>

          {mode === 'catalog' && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">Pick a mission template to pre-fill</p>
              {ageMissions.length === 0 ? (
                <p className="text-xs text-slate-500 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  No catalog missions available for this age group yet. Switch to Custom task or seed missions in Admin.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto grid gap-2 pr-1">
                  {ageMissions.map((m) => {
                    const selected = selectedMissionId === m.missionId;
                    return (
                      <button
                        key={m.missionId}
                        type="button"
                        onClick={() => applyMissionTemplate(m)}
                        className={`rounded-xl border p-3 text-left transition-colors flex items-center justify-between gap-3 ${
                          selected ? 'border-teal-600 bg-teal-50/60' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">{m.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {m.category} · {m.estimatedMinutes} min
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-amber-800 tabular-nums shrink-0">
                          +{m.rewardCoins}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Task title</label>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="e.g., Tidy your study desk or read 20 pages"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MissionCategory)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {MISSION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Proof required</label>
                <select
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value as ProofType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="PARENT_CONFIRM">Parent confirmation</option>
                  <option value="PHOTO">Photo proof</option>
                  <option value="REFLECTION">Written reflection</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Instructions</label>
              <textarea
                rows={2}
                required
                maxLength={400}
                placeholder="What should your child do to complete this task?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Coins</label>
                <input
                  type="number"
                  min={5}
                  max={500}
                  required
                  value={rewardCoins}
                  onChange={(e) => setRewardCoins(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Minutes</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  required
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Due date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AssignedTaskPriority)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  <option value="NORMAL">Normal</option>
                  <option value="TODAY">Today</option>
                  <option value="PRIORITY">Priority</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Optional encouraging note</label>
              <input
                type="text"
                maxLength={240}
                placeholder="e.g., Let's finish this before dinner!"
                value={parentNote}
                onChange={(e) => setParentNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Allotting task...' : `Allot task to ${child.name}`}
            </button>
          </form>
        </div>

        {/* Allotted Tasks Queue */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">Allotted tasks history</h2>
            <span className="text-xs text-slate-500 tabular-nums">{assignedTasks.length} total</span>
          </div>

          {assignedTasks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No tasks allotted to {child.name} yet. Assign a catalog mission or a custom family chore.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {assignedTasks.map((task) => (
                <li key={task.assignmentId} className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{task.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{task.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums inline-flex items-center gap-0.5 text-amber-800 font-medium">
                          <Coins className="h-3 w-3" /> +{task.rewardCoins}
                        </span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <Calendar className="h-3 w-3" /> {task.dueDate}
                            </span>
                          </>
                        )}
                        {task.priority === 'PRIORITY' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-rose-700">Priority</span>
                          </>
                        )}
                        {task.priority === 'TODAY' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-teal-700">Today</span>
                          </>
                        )}
                      </p>
                      {task.parentNote && <p className="text-xs text-slate-600 mt-1">Note: {task.parentNote}</p>}
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                        task.status === 'APPROVED'
                          ? 'text-emerald-700'
                          : task.status === 'SUBMITTED'
                            ? 'text-amber-700'
                            : task.status === 'CANCELLED'
                              ? 'text-slate-400'
                              : 'text-teal-700'
                      }`}
                    >
                      {task.status === 'APPROVED' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : task.status === 'CANCELLED' ? (
                        <XCircle className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {task.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {task.status === 'SUBMITTED' && (
                      <button
                        type="button"
                        onClick={onJumpToApprovals}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        Review proof
                      </button>
                    )}
                    {task.status === 'ASSIGNED' && (
                      <button
                        type="button"
                        onClick={() => void onUpdateStatus(task.assignmentId, 'CANCELLED')}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel task
                      </button>
                    )}
                    {(task.status === 'CANCELLED' || task.status === 'APPROVED') && (
                      <button
                        type="button"
                        onClick={() => void onUpdateStatus(task.assignmentId, 'ASSIGNED')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3 w-3" /> Re-assign
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDelete(task.assignmentId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
