import React, { useState, useMemo } from 'react';
import {
  Activity,
  Atom,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderPlus,
  GraduationCap,
  HeartPulse,
  Layers,
  Plus,
  Radio,
  Scale,
  Search,
  Sparkles,
  Sprout,
  Trash2,
  Users,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  type DepartmentDiscipline,
  type FacultyCategory,
  getMergedGlobalFaculties,
  saveCustomFaculty,
  deleteCustomFaculty,
  searchGlobalFaculties,
} from '../data/universityFaculties.ts';
import type { AcademicLevel, UniversityMaterial } from '../lib/api.ts';
import {
  buildCloneTrackForDepartment,
  loadAcademyProgress,
  mapAcademicLevelToStudyLevel,
  type StudyLevelKey,
} from '../data/educationAcademy.ts';
import { AcademyCloneWorkbench } from './AcademyCloneWorkbench.tsx';
import {
  getSelectedLibraryCountryCode,
  saveTextToLibrary,
} from '../lib/libraryStore.ts';

interface UniversityFacultiesDirectoryProps {
  onSelectDiscipline: (dept: DepartmentDiscipline, autoSeek?: boolean) => void;
  onIngestDirectPapers: (papers: UniversityMaterial[], deptName: string) => void;
  onOpenCloneTrack?: (dept: DepartmentDiscipline) => void;
  defaultLevel?: StudyLevelKey;
  onRecordAuditNote?: (note: string) => void;
  currentQuery?: string;
  onClose?: () => void;
}

export const UniversityFacultiesDirectory: React.FC<UniversityFacultiesDirectoryProps> = ({
  onSelectDiscipline,
  onIngestDirectPapers,
  defaultLevel = 'undergraduate',
  onRecordAuditNote,
  currentQuery,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [expandedFaculties, setExpandedFaculties] = useState<Record<string, boolean>>({});
  const [openInlineDeptId, setOpenInlineDeptId] = useState<string | null>(null);
  const academyProgress = useMemo(
    () => loadAcademyProgress(),
    [openInlineDeptId]
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [savedDeptIds, setSavedDeptIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Custom faculty creator form state
  const [customName, setCustomName] = useState('');
  const [customFacultyId, setCustomFacultyId] = useState('fac_business_management');
  const [customCollege, setCustomCollege] = useState('');
  const [customFacultyTitle, setCustomFacultyTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customTopics, setCustomTopics] = useState('');
  const [customSearchQuery, setCustomSearchQuery] = useState('');
  const [customLevel, setCustomLevel] = useState<AcademicLevel>('masters');

  // Trigger re-render on custom faculty save/delete
  const [refreshNonce, setRefreshNonce] = useState(0);

  const allFaculties = useMemo(() => {
    // depend on refreshNonce
    return getMergedGlobalFaculties();
  }, [refreshNonce]);

  const searchResults = useMemo(() => {
    return searchGlobalFaculties(searchQuery, allFaculties);
  }, [searchQuery, allFaculties]);

  const filteredFaculties = useMemo(() => {
    let list = searchResults.faculties;
    if (selectedDomain === 'business_commerce') {
      list = list.filter((f) => f.domain === 'business_sports');
    } else if (selectedDomain === 'law_policy') {
      list = list.filter((f) => f.domain === 'law_policy');
    } else if (selectedDomain === 'health_medicine') {
      list = list.filter((f) => f.domain === 'health_medicine');
    } else if (selectedDomain === 'stem') {
      list = list.filter((f) => f.domain === 'stem');
    } else if (selectedDomain === 'social_sciences') {
      list = list.filter((f) => f.domain === 'social_sciences');
    } else if (selectedDomain === 'humanities') {
      list = list.filter((f) => f.domain === 'humanities' || f.domain === 'applied_arts');
    } else if (selectedDomain === 'custom') {
      list = list
        .map((f) => ({
          ...f,
          departments: f.departments.filter((d) => d.isCustom),
        }))
        .filter((f) => f.departments.length > 0);
    }
    return list;
  }, [searchResults, selectedDomain]);

  const totalDepartments = useMemo(() => {
    return allFaculties.reduce((acc, f) => acc + f.departments.length, 0);
  }, [allFaculties]);

  const customCount = useMemo(() => {
    return allFaculties.flatMap((f) => f.departments).filter((d) => d.isCustom).length;
  }, [allFaculties]);

  const toggleExpand = (id: string) => {
    setExpandedFaculties((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const f of allFaculties) next[f.id] = true;
    setExpandedFaculties(next);
  };

  const collapseAll = () => {
    setExpandedFaculties({});
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    const targetFac = allFaculties.find((f) => f.id === customFacultyId);
    const newDept: DepartmentDiscipline = {
      id: `custom_dept_${Date.now().toString(36)}`,
      name: customName.trim(),
      facultyId: customFacultyId,
      facultyName: targetFac?.name || customFacultyTitle || 'Custom College Faculty',
      collegeName: targetFac?.collegeName || customCollege || 'Specialized Collegiate Division',
      description: customDescription.trim() || `Specialized research discipline in ${customName.trim()}.`,
      keyTopics: customTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      searchQuery: customSearchQuery.trim() || `${customName.trim()} academic peer-reviewed research`,
      recommendedLevel: customLevel,
      badge: 'Custom Created',
      isCustom: true,
    };

    saveCustomFaculty(newDept);
    setRefreshNonce((n) => n + 1);
    setShowCreateModal(false);
    setCustomName('');
    setCustomDescription('');
    setCustomTopics('');
    setCustomSearchQuery('');
    showToast(`Created custom faculty discipline "${newDept.name}" successfully.`);
  };

  const handleDeleteCustom = (deptId: string, name: string) => {
    deleteCustomFaculty(deptId);
    setConfirmDeleteId(null);
    setRefreshNonce((n) => n + 1);
    showToast(`Removed custom department "${name}".`);
  };

  const renderIcon = (iconName: string) => {
    switch (iconName) {
      case 'Briefcase':
        return <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'Activity':
        return <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'Scale':
        return <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'HeartPulse':
        return <HeartPulse className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
      case 'Cpu':
        return <Cpu className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case 'Atom':
        return <Atom className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
      case 'Users':
        return <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />;
      case 'BookOpen':
        return <BookOpen className="w-4 h-4 text-amber-700 dark:text-amber-300" />;
      case 'GraduationCap':
        return <GraduationCap className="w-4 h-4 text-blue-700 dark:text-blue-400" />;
      case 'Sprout':
        return <Sprout className="w-4 h-4 text-green-600 dark:text-green-400" />;
      case 'Building2':
        return <Building2 className="w-4 h-4 text-slate-600 dark:text-slate-400" />;
      case 'Radio':
        return <Radio className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
      default:
        return <GraduationCap className="w-4 h-4 text-blue-600" />;
    }
  };

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[11px] text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SEARCH AND FILTER BAR */}
      <div className="p-4 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search all global faculties, collegiate divisions & departments (e.g. 'sport business', 'finance', 'orthopedics', 'robotics')..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100 placeholder-stone-400 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-stone-400 hover:text-stone-600 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow-xs transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              + Create Custom Faculty
            </button>
            <button
              type="button"
              onClick={expandAll}
              className="px-2.5 py-1.5 text-xs text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200 border border-stone-200 dark:border-zinc-800 rounded-md"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2.5 py-1.5 text-xs text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-zinc-200 border border-stone-200 dark:border-zinc-800 rounded-md"
            >
              Collapse
            </button>
          </div>
        </div>

        {/* DOMAIN FILTER PILLS */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: `All Faculties (${totalDepartments})` },
            { id: 'business_commerce', label: '💼 Business & Commerce' },
            { id: 'law_policy', label: '⚖️ Law & Policy' },
            { id: 'health_medicine', label: '🏥 Medicine & Health' },
            { id: 'stem', label: '💻 STEM & Technology' },
            { id: 'social_sciences', label: '🏛️ Social Sciences' },
            { id: 'humanities', label: '🎨 Humanities & Arts' },
            { id: 'custom', label: `⭐ Custom Created (${customCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedDomain(tab.id)}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                selectedDomain === tab.id
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* FACULTIES ACCORDION LIST */}
      <div className="space-y-3">
        {filteredFaculties.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl space-y-2 text-xs text-stone-500">
            <GraduationCap className="w-8 h-8 mx-auto text-stone-400" />
            <div className="font-semibold text-stone-800 dark:text-zinc-200">
              No matching faculties or departments found
            </div>
            <p>Try searching for a different keyword or create a custom faculty discipline above.</p>
          </div>
        ) : (
          filteredFaculties.map((fac) => {
            const isExpanded = Boolean(expandedFaculties[fac.id]);
            return (
              <div
                key={fac.id}
                className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs transition-shadow"
              >
                {/* Faculty Header */}
                <button
                  type="button"
                  onClick={() => toggleExpand(fac.id)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-stone-50/80 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-stone-100 dark:bg-zinc-800 shrink-0">
                      {renderIcon(fac.iconName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-stone-900 dark:text-zinc-100 truncate">
                          {fac.name}
                        </h4>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold">
                          {fac.departments.length} Department{fac.departments.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 dark:text-zinc-400 truncate">
                        {fac.collegeName} · {fac.description}
                      </div>
                    </div>
                  </div>

                  <div className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-zinc-200 shrink-0">
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </div>
                </button>

                {/* Department list when expanded */}
                {isExpanded && (
                  <div className="border-t border-stone-200 dark:border-zinc-800 divide-y divide-stone-100 dark:divide-zinc-800/60 bg-stone-50/40 dark:bg-zinc-950/30">
                    {fac.departments.map((dept) => {
                      const isInlineOpen = openInlineDeptId === dept.id;
                      const deptLevel =
                        defaultLevel && !defaultLevel.startsWith('grade_')
                          ? defaultLevel
                          : mapAcademicLevelToStudyLevel(dept.recommendedLevel);
                      const deptTrack = buildCloneTrackForDepartment(dept, deptLevel, fac.domain);
                      const doneLessons = (academyProgress.completedLessons[deptTrack.id] || []).length;
                      const totalLessons = deptTrack.modules.reduce((s, m) => s + m.lessons.length, 0);
                      return (
                        <div
                          key={dept.id}
                          className={`p-4 space-y-2.5 transition-colors ${
                            dept.isCustom
                              ? 'bg-emerald-50/30 dark:bg-emerald-950/10 border-l-4 border-l-emerald-500'
                              : 'hover:bg-white dark:hover:bg-zinc-900/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="space-y-1 max-w-2xl">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-stone-900 dark:text-zinc-100">
                                  {dept.name}
                                </span>
                                {dept.badge && (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      dept.isCustom
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
                                    }`}
                                  >
                                    {dept.badge}
                                  </span>
                                )}
                                <span className="text-[11px] font-mono text-stone-400 uppercase">
                                  {dept.recommendedLevel}
                                </span>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60">
                                  {deptTrack.modules.length} courses · {deptTrack.tests.length} {deptTrack.tests.length === 1 ? 'test' : 'tests'} · 1 exam ({deptTrack.examination.durationMinutes}m)
                                </span>
                                {doneLessons > 0 && (
                                  <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                    {doneLessons}/{totalLessons} done
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-stone-600 dark:text-zinc-300 leading-relaxed">
                                {dept.description}
                              </p>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {dept.curatedPapers && dept.curatedPapers.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onIngestDirectPapers(dept.curatedPapers || [], dept.name);
                                    showToast(`Ingested ${dept.curatedPapers?.length} curated papers for "${dept.name}"!`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-md shadow-xs transition-colors"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  Load Curated
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectDiscipline(dept, false);
                                  showToast(`Selected "${dept.name}" for University Seeker.`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-stone-700 dark:text-zinc-200 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-700 transition-colors"
                              >
                                Select for Seeker
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectDiscipline(dept, true);
                                  showToast(`Auto-seeking academic literature for "${dept.name}"...`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-md shadow-xs transition-colors"
                              >
                                <Search className="w-3.5 h-3.5" />
                                Seek Literature
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const cc = getSelectedLibraryCountryCode();
                                  const title = `${dept.name} — University Guide.txt`;
                                  const lines = [
                                    `${dept.name} (${fac.name})`,
                                    `Level: ${deptLevel}`,
                                    '',
                                    dept.description || '',
                                    '',
                                    dept.keyTopics.length
                                      ? `Key Topics:\n${dept.keyTopics.map((t) => `- ${t}`).join('\n')}`
                                      : '',
                                    '',
                                    dept.curatedPapers && dept.curatedPapers.length
                                      ? `Recommended References:\n${dept.curatedPapers
                                          .map(
                                            (p) =>
                                              `- ${p.title}${p.year ? ` (${p.year})` : ''}${
                                                p.url ? ` — ${p.url}` : ''
                                              }`
                                          )
                                          .join('\n')}`
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join('\n');
                                  const added = await saveTextToLibrary(title, lines, cc);
                                  setSavedDeptIds((prev) => ({ ...prev, [dept.id]: true }));
                                  showToast(
                                    added
                                      ? `Saved "${dept.name}" to your offline Library.`
                                      : `"${dept.name}" is already saved in your Library.`
                                  );
                                  onRecordAuditNote?.(
                                    `Saved university department guide to Library: ${dept.name}`
                                  );
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap ${
                                  savedDeptIds[dept.id]
                                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                    : 'border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-stone-700 dark:text-zinc-200 hover:border-blue-600'
                                }`}
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                                <span>{savedDeptIds[dept.id] ? 'Saved' : 'Save to Library'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenInlineDeptId((prev) => (prev === dept.id ? null : dept.id))
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md shadow-xs transition-colors ${
                                  isInlineOpen
                                    ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                }`}
                              >
                                <GraduationCap className="w-3.5 h-3.5" />
                                {isInlineOpen ? 'Hide Courses & Exam' : 'Courses, Tests & Exam'}
                              </button>
                              {dept.isCustom &&
                                (confirmDeleteId === dept.id ? (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCustom(dept.id, dept.name)}
                                      className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 text-[11px] border border-stone-300 dark:border-zinc-700 rounded text-stone-600 dark:text-zinc-300"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(dept.id)}
                                    className="p-1.5 text-rose-600 hover:text-rose-800 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                    title="Delete custom department"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                            </div>
                          </div>

                          {/* Key topics badges */}
                          {dept.keyTopics.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-1">
                              <span className="text-[10px] text-stone-400 font-medium mr-1">Topics:</span>
                              {dept.keyTopics.map((topic, tidx) => (
                                <span
                                  key={tidx}
                                  className="px-2 py-0.5 rounded text-[10px] bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-zinc-300"
                                >
                                  {topic}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Inline Courses, Tests, Timed Examination & Profession Requirements */}
                          {isInlineOpen && (
                            <div className="pt-3 border-t border-stone-200 dark:border-zinc-800">
                              <AcademyCloneWorkbench
                                defaultTool="university_faculties"
                                defaultLevel={deptLevel}
                                defaultDepartmentId={dept.id}
                                lockedTool
                                lockedDiscipline
                                compact
                                onRecordAuditNote={onRecordAuditNote}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* CREATE CUSTOM FACULTY MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-xl shadow-xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                  Create &amp; Register Custom Faculty Discipline
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-zinc-200 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                  Department / Academic Discipline Title <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Sport Analytics &amp; Player Tracking, Quantum Cryptography, Sports Nutrition..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                    Parent College / Faculty Division
                  </label>
                  <select
                    value={customFacultyId}
                    onChange={(e) => setCustomFacultyId(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
                  >
                    {allFaculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                    Recommended Academic Level
                  </label>
                  <select
                    value={customLevel}
                    onChange={(e) => setCustomLevel(e.target.value as AcademicLevel)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
                  >
                    <option value="undergraduate">Undergraduate</option>
                    <option value="honours">Honours</option>
                    <option value="masters">Master's</option>
                    <option value="doctoral">Doctoral / PhD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                  Research Description &amp; Scope
                </label>
                <textarea
                  rows={2}
                  value={customDescription}
                  onChange={(e) => setCustomDescription(e.target.value)}
                  placeholder="Describe the research scope, institutional methodology, and analytical frameworks of this discipline..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                  Syllabus Pillars &amp; Core Topics (Comma-separated)
                </label>
                <input
                  type="text"
                  value={customTopics}
                  onChange={(e) => setCustomTopics(e.target.value)}
                  placeholder="e.g. Venue Economics, Athlete Biometrics, NIL Contract Law, Digital Ticketing"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-stone-700 dark:text-zinc-300 font-semibold mb-1">
                  Academic Literature Search Query
                </label>
                <input
                  type="text"
                  value={customSearchQuery}
                  onChange={(e) => setCustomSearchQuery(e.target.value)}
                  placeholder="Keywords sent to OpenAlex, Crossref, arXiv &amp; Wikipedia (optional, defaults to title)"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg text-stone-900 dark:text-zinc-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-stone-300 dark:border-zinc-700 rounded-lg font-medium text-stone-700 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg shadow-sm"
                >
                  Save &amp; Register Faculty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
