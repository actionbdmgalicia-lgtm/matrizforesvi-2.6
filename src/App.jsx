import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Settings, X, Calendar as CalendarIcon, Edit2, List, LayoutGrid, AlertCircle, Cloud, Link as LinkIcon, Loader2, CheckCircle2, Archive, RotateCcw, Trash2, CheckSquare, User, Repeat, Percent, MessageSquare, CalendarClock, CheckSquare2 as CheckSquareIcon, PlusCircle, MinusCircle, Clock, Eye, EyeOff } from 'lucide-react';

// --- IMPORTACIONES DE FIREBASE ---
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';

// 🔴 🔴 PEGA TUS DATOS DE FIREBASE AQUÍ 🔴 🔴
const firebaseConfig = {
  apiKey: "AIzaSyAlZ9p8w8QSjK7R5PFPLyVY2gUg0F3niug",
  authDomain: "matrizforesvi.firebaseapp.com",
  projectId: "matrizforesvi",
  storageBucket: "matrizforesvi.firebasestorage.app",
  messagingSenderId: "135308542114",
  appId: "1:135308542114:web:8bd1fc8e4c4107cc3e97fb",
  measurementId: "G-TDYX5PFGNM"
};

// Inicialización segura
let db, auth;
try {
  if (firebaseConfig.apiKey && firebaseConfig.apiKey.length > 5) {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    signInAnonymously(auth).catch((err) => console.error("Error Auth:", err)); 
  }
} catch (e) {
  console.error("Error iniciando Firebase:", e);
}

const App = () => {
  const [syncId, setSyncId] = useState(() => localStorage.getItem('matriz_sync_id') || '');
  const [isSyncing, setIsSyncing] = useState(false);
  
  const defaultTasks = [
    { id: 1, title: 'Tarea Ejemplo', importance: 100, size: 8, progress: 0, completed: false, deadline: new Date().toISOString().split('T')[0], recurrence: 'none', delegatedTo: '', subtasks: [], useChecklist: false },
  ];

  // --- MIGRACIÓN DE DATOS ---
  const migrateTask = (task) => {
    return {
      id: task.id || Date.now(),
      title: task.title || 'Sin título',
      importance: task.importance || 50,
      deadline: task.deadline || new Date().toISOString().split('T')[0],
      completed: task.completed || false,
      size: task.size || 5,
      progress: task.progress || 0,
      recurrence: task.recurrence || 'none',
      delegatedTo: task.delegatedTo || '',
      delegatedDate: task.delegatedDate || new Date().toISOString().split('T')[0],
      delegatedNote: task.delegatedNote || '',
      useChecklist: task.useChecklist || false,
      subtasks: Array.isArray(task.subtasks) ? task.subtasks : [] 
    };
  };

  const [tasks, setTasks] = useState(() => {
    try {
      let local = localStorage.getItem('matriz_tasks');
      if (local) {
        const parsed = JSON.parse(local);
        return Array.isArray(parsed) ? parsed.map(migrateTask) : defaultTasks;
      }
      return defaultTasks;
    } catch (e) { return defaultTasks; }
  });

  const [config, setConfig] = useState(() => {
    const local = localStorage.getItem('matriz_config');
    const defaults = { 
        daysThreshold: 3, 
        importanceThreshold: 50, 
        urgencyMaxDays: 30,
        maxBubbleSize: 100,
        delegationFilter: 'all'
    };
    const loaded = local ? JSON.parse(local) : defaults;
    return { ...defaults, ...loaded };
  });

  // --- ESTADOS UI ---
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewMode, setViewMode] = useState('matrix'); 
  const [tempSyncId, setTempSyncId] = useState('');
  
  const today = new Date().toISOString().split('T')[0];
  const [formData, setFormData] = useState({ 
    title: '', importance: 50, size: 5, deadline: today, 
    progress: 0, recurrence: 'none', 
    delegatedTo: '', delegatedDate: today, delegatedNote: '',
    useChecklist: false, subtasks: []
  });
  const [newSubtaskText, setNewSubtaskText] = useState('');

  // --- SINCRONIZACIÓN ---
  useEffect(() => {
    if (!syncId || !db) return;
    setIsSyncing(true);
    const docRef = doc(db, 'matrices', syncId);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      setIsSyncing(false);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.tasks) {
            setTasks(data.tasks.map(migrateTask));
            localStorage.setItem('matriz_tasks', JSON.stringify(data.tasks));
        }
        if (data.config) {
            setConfig(prev => ({...prev, ...data.config}));
            localStorage.setItem('matriz_config', JSON.stringify(data.config));
        }
      } else {
        setDoc(docRef, { tasks, config }, { merge: true });
      }
    });
    return () => unsubscribe();
  }, [syncId]);

  const saveData = (newTasks, newConfig) => {
    if (newTasks) setTasks(newTasks);
    if (newConfig) setConfig(newConfig);
    const tSave = newTasks || tasks;
    const cSave = newConfig || config;
    localStorage.setItem('matriz_tasks', JSON.stringify(tSave));
    localStorage.setItem('matriz_config', JSON.stringify(cSave));
    if (syncId && db) {
      setIsSyncing(true);
      setDoc(doc(db, 'matrices', syncId), { tasks: tSave, config: cSave, lastUpdated: new Date().toISOString() }, { merge: true })
        .then(() => setIsSyncing(false)).catch(() => setIsSyncing(false));
    }
  };

  // --- HELPERS BÁSICOS ---
  const getWeekNumber = (d) => { d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay()||7)); var yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1)); return Math.ceil((((d - yearStart) / 86400000) + 1)/7); }
  
  const getSizeLabel = (val) => {
    if (val <= 3) return 'S';
    if (val <= 6) return 'M';
    if (val <= 8) return 'L';
    return 'XL';
  };

  const getDaysRemaining = (deadline) => {
    const now = new Date(); now.setHours(0,0,0,0);
    const target = new Date(deadline); target.setHours(0,0,0,0);
    return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  };

  const getQuadrant = (task) => {
    const days = getDaysRemaining(task.deadline);
    const urgent = days <= config.daysThreshold;
    const important = task.importance >= config.importanceThreshold;
    if (important && urgent) return 'q1';
    if (important && !urgent) return 'q2';
    if (!important && urgent) return 'q3';
    return 'q4';
  };

  const formatRecurrenceTitle = (baseTitle, date, type) => {
    const cleanTitle = baseTitle.replace(/\s*\(.*\)$/, '');
    const d = new Date(date);
    let suffix = '';
    if (type === 'monthly') suffix = `(${d.toLocaleDateString('es-ES', { month: 'long' })})`;
    else if (type === 'weekly') suffix = `(Semana ${getWeekNumber(d)})`;
    else if (type === 'daily') suffix = `(${d.toLocaleDateString('es-ES', { weekday: 'long' })})`;
    if(suffix.length > 2) suffix = suffix.replace(/\((.)/, (match) => match.toUpperCase());
    return `${cleanTitle} ${suffix}`;
  };

  // --- TAREAS ACTIVAS Y FILTRADO ---
  const activeTasks = useMemo(() => tasks.filter(t => !t.completed), [tasks]);
  const completedTasks = useMemo(() => tasks.filter(t => t.completed), [tasks]);

  const filteredActiveTasks = useMemo(() => {
    return activeTasks.filter(t => {
        // 1. Filtro de Tiempo
        const days = getDaysRemaining(t.deadline);
        if (days > config.urgencyMaxDays) return false;

        // 2. Filtro de Delegación
        if (config.delegationFilter === 'mine' && t.delegatedTo) return false;
        if (config.delegationFilter === 'delegated' && !t.delegatedTo) return false;

        return true;
    });
  }, [activeTasks, config]);

  // --- MANEJADORES ---
  const checkAutoCompletion = (taskData) => {
    if (taskData.useChecklist && taskData.subtasks.length > 0) {
        return taskData.subtasks.every(s => s.done);
    } else if (!taskData.useChecklist && taskData.progress === 100) {
        return true;
    }
    return false;
  };

  const handleSaveTask = () => {
    if (!formData.title.trim()) return;
    
    const isAutoCompleted = checkAutoCompletion(formData);
    const taskToSave = { 
        ...formData, 
        completed: isAutoCompleted || (editingId ? false : false) 
    };

    if (isAutoCompleted) taskToSave.progress = 100;

    let newTasks;
    if (editingId) {
      if (isAutoCompleted) {
          handleCompleteTask({...taskToSave, id: editingId}, true); 
          return;
      }
      newTasks = tasks.map(t => t.id === editingId ? { ...t, ...taskToSave } : t);
    } else {
      newTasks = [...tasks, { ...taskToSave, id: Date.now(), completed: false }];
    }
    
    saveData(newTasks, null);
    closeModal();
  };

  const handleCompleteTask = (task, isFromEdit = false) => {
    let newTasks = isFromEdit ? [...tasks] : [...tasks]; 
    
    if (isFromEdit) {
        newTasks = newTasks.map(t => t.id === task.id ? { ...task, completed: true } : t);
    } else {
        newTasks = newTasks.map(t => t.id === task.id ? { ...t, completed: !t.completed, progress: 100 } : t);
    }

    const isCompleting = isFromEdit ? true : !task.completed;
    
    if (isCompleting && task.recurrence && task.recurrence !== 'none') {
        let nextDate = new Date(task.deadline);
        if (task.recurrence === 'daily') nextDate.setDate(nextDate.getDate() + 1);
        if (task.recurrence === 'weekly') nextDate.setDate(nextDate.getDate() + 7);
        if (task.recurrence === 'monthly') nextDate.setMonth(nextDate.getMonth() + 1);
        if (task.recurrence === 'completion') { nextDate = new Date(); nextDate.setDate(nextDate.getDate() + 1); }

        const nextDateStr = nextDate.toISOString().split('T')[0];
        let suffix = '';
        if (task.recurrence === 'daily') suffix = ' (Siguiente)';
        else if (task.recurrence === 'weekly') suffix = ` (Sem ${getWeekNumber(nextDate)})`;
        else if (task.recurrence === 'monthly') suffix = ` (${nextDate.toLocaleDateString('es-ES',{month:'long'})})`;

        const cleanTitle = task.title.replace(/\s*\(.*\)$/, '');
        
        newTasks.push({
            ...task, 
            id: Date.now(), 
            title: `${cleanTitle}${suffix}`,
            deadline: nextDateStr, 
            completed: false, 
            progress: 0, 
            subtasks: task.subtasks.map(s => ({ ...s, done: false }))
        });
    }
    
    saveData(newTasks, null);
    if(isFromEdit) closeModal();
  };

  const handleDelete = (id) => { if(confirm('¿Borrar?')) saveData(tasks.filter(t => t.id !== id), null); };
  const toggleComplete = (id) => { const t = tasks.find(x => x.id === id); if(t) handleCompleteTask(t); };

  // Modal helpers
  const openNewModal = () => { setEditingId(null); setFormData({ title: '', importance: 50, size: 5, progress: 0, deadline: today, recurrence: 'none', delegatedTo: '', delegatedDate: today, delegatedNote: '', useChecklist: false, subtasks: [] }); setIsModalOpen(true); };
  const openEditModal = (t) => { setEditingId(t.id); setFormData(migrateTask(t)); setIsModalOpen(true); };
  const closeModal = () => { setIsModalOpen(false); setEditingId(null); };

  // Checklist helpers
  const addSubtask = () => { 
      if (!newSubtaskText.trim()) return; 
      const updated = [...formData.subtasks, { id: Date.now(), text: newSubtaskText, done: false }];
      const progress = Math.round((updated.filter(s => s.done).length / updated.length) * 100);
      setFormData({ ...formData, subtasks: updated, progress }); 
      setNewSubtaskText(''); 
  };
  const toggleSubtask = (subId) => { 
      const updated = formData.subtasks.map(s => s.id === subId ? { ...s, done: !s.done } : s); 
      const progress = Math.round((updated.filter(s => s.done).length / updated.length) * 100);
      setFormData({ ...formData, subtasks: updated, progress }); 
  };
  const removeSubtask = (subId) => {
      const updated = formData.subtasks.filter(s => s.id !== subId);
      const progress = updated.length > 0 ? Math.round((updated.filter(s => s.done).length / updated.length) * 100) : 0;
      setFormData({ ...formData, subtasks: updated, progress });
  };

  // --- UI COMPONENTS ---
  const QUADRANT_CONFIG = {
    q1: { label: '¡ACTUAR!', emoji: '💣', color: '#ef4444', text: 'text-red-700', border: 'border-red-600', bgLight: 'bg-red-50' },
    q2: { label: 'PLANIFICAR', emoji: '💰', color: '#3b82f6', text: 'text-blue-700', border: 'border-blue-600', bgLight: 'bg-blue-50' },
    q3: { label: 'DELEGAR', emoji: '🔥', color: '#f97316', text: 'text-orange-700', border: 'border-orange-600', bgLight: 'bg-orange-50' },
    q4: { label: 'IGNORAR', emoji: '😴', color: '#9ca3af', text: 'text-gray-700', border: 'border-gray-500', bgLight: 'bg-gray-50' },
  };
  const OVERDUE_COLOR = '#334155';

  const BubbleTask = ({ task }) => {
    const daysLeft = getDaysRemaining(task.deadline);
    const isOverdue = daysLeft < 0;
    const quadrant = getQuadrant(task);
    const configStyle = QUADRANT_CONFIG[quadrant];
    const mainColor = isOverdue ? OVERDUE_COLOR : configStyle.color;
    
    let xPos = (daysLeft / config.urgencyMaxDays) * 100;
    xPos = Math.max(5, Math.min(95, xPos)); 
    let yPos = 100 - task.importance;
    yPos = Math.max(5, Math.min(95, yPos));
    
    const minSize = 30;
    const maxSize = config.maxBubbleSize || 100;
    const sizeRatio = (task.size || 5) / 10; 
    const sizePx = minSize + (sizeRatio * (maxSize - minSize));

    const isDelegated = task.delegatedTo && task.delegatedTo.trim() !== '';
    const borderStyle = isDelegated ? '4px dashed white' : '2px solid white';
    const backgroundStyle = `linear-gradient(to top, ${mainColor} ${task.progress}%, ${isOverdue ? '#94a3b8' : '#f8fafc'} ${task.progress}%)`;

    return (
      <div 
        onClick={() => openEditModal(task)}
        className="absolute flex flex-col items-center justify-center rounded-full cursor-pointer hover:scale-110 transition-transform z-10 group text-slate-700 font-bold shadow-md"
        style={{ 
          left: `${xPos}%`, top: `${yPos}%`, width: `${sizePx}px`, height: `${sizePx}px`,
          transform: 'translate(-50%, -50%)', background: backgroundStyle, border: borderStyle, borderColor: isDelegated ? mainColor : 'white',
          color: task.progress > 50 ? 'white' : (isOverdue ? 'white' : 'black')
        }}
      >
        <span className="text-xl drop-shadow-sm z-10">{configStyle.emoji}</span>
        <span className="text-[9px] leading-none mt-0.5 z-10 font-bold uppercase tracking-tighter opacity-80 truncate px-0.5 max-w-full">
            {task.title.substring(0, 5)}{task.title.length > 5 ? '.' : ''}
        </span>

        {/* Tooltip */}
        <div className="absolute -bottom-12 opacity-0 group-hover:opacity-100 bg-slate-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap transition-opacity pointer-events-none z-50 shadow-lg border border-slate-600">
            {task.title}
        </div>

        {/* BOTÓN COMPLETAR SIEMPRE VISIBLE */}
        <button 
            onDoubleClick={(e) => { e.stopPropagation(); toggleComplete(task.id); }}
            className="absolute -top-3 -right-3 bg-white text-green-600 rounded-full p-0.5 shadow-md border-2 border-green-200 hover:scale-110 z-50"
            title="Doble click para completar"
        >
            <CheckCircle2 size={16} strokeWidth={3} />
        </button>

        {/* ICONO DELEGADO SIEMPRE VISIBLE */}
        {isDelegated && (
            <div className="absolute -top-1 -left-1 bg-orange-100 text-orange-600 rounded-full p-0.5 shadow-md border border-orange-200 z-50">
                <User size={12} strokeWidth={2.5}/>
            </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-[100dvh] bg-slate-50 font-sans flex flex-col overflow-hidden text-slate-800">
      
      {/* HEADER */}
      <div className="absolute top-4 right-4 z-50 flex gap-2 items-center">
        {syncId && <div className="hidden md:flex items-center gap-1 text-xs font-mono bg-blue-50 text-blue-600 px-2 py-1 rounded-full border border-blue-100 mr-2 animate-pulse">☁️ {syncId}</div>}
        <button onClick={() => setIsSyncModalOpen(true)} className={`p-3 rounded-full shadow-sm border ${syncId ? 'bg-blue-50 text-blue-600' : 'bg-white text-slate-400'}`}><Cloud size={24}/></button>
        <div className="h-8 w-px bg-slate-300 mx-1"></div>
        <button onClick={() => setViewMode('matrix')} className={`p-3 rounded-full shadow-sm border ${viewMode === 'matrix' ? 'bg-slate-800 text-white' : 'bg-white text-slate-500'}`}><LayoutGrid size={24} /></button>
        <button onClick={() => setViewMode('list')} className={`p-3 rounded-full shadow-sm border ${viewMode === 'list' ? 'bg-slate-800 text-white' : 'bg-white text-slate-500'}`}><List size={24} /></button>
        <button onClick={() => setViewMode('history')} className={`p-3 rounded-full shadow-sm border relative ${viewMode === 'history' ? 'bg-slate-800 text-white' : 'bg-white text-slate-500'}`}><Archive size={24} /></button>
        <button onClick={() => setIsConfigOpen(!isConfigOpen)} className="p-3 bg-white rounded-full shadow-sm border text-slate-500 ml-2"><Settings size={24} /></button>
        <button onClick={openNewModal} className="p-3 bg-indigo-600 text-white rounded-full shadow-lg active:scale-95 transition-transform ml-1 hover:bg-indigo-700"><Plus size={24} /></button>
      </div>

      <div className="absolute top-6 left-6 z-40 pointer-events-none opacity-40">
        <h1 className="text-3xl font-black tracking-tighter text-slate-900 uppercase">
          {viewMode === 'matrix' ? 'Radar' : viewMode === 'list' ? 'Tareas' : 'Archivo'}
        </h1>
      </div>

      <main className="flex-1 relative w-full h-full overflow-hidden">
        
        {/* VISTA MATRIZ */}
        {viewMode === 'matrix' && (
          <div className="w-full h-full relative overflow-hidden bg-slate-100 cursor-crosshair">
            <div className="absolute top-0 bottom-0 w-0.5 bg-red-300/50 border-l border-dashed border-red-400 z-0" style={{ left: `${(config.daysThreshold / config.urgencyMaxDays) * 100}%` }}></div>
            <div className="absolute h-0.5 bg-blue-300/50 border-t border-dashed border-blue-400 z-0 pointer-events-none" style={{ top: `${100 - config.importanceThreshold}%`, left: '-50%', width: '200%', transform: 'rotate(-10deg)', transformOrigin: 'center' }}></div>
            <div className="absolute bottom-2 left-4 text-xs font-bold text-slate-400">HOY</div>
            <div className="absolute bottom-2 right-4 text-xs font-bold text-slate-400">FUTURO (+{config.urgencyMaxDays}d)</div>
            <div className="absolute top-4 left-2 text-xs font-bold text-slate-400 -rotate-90 origin-left">IMPORTANTE</div>

            {filteredActiveTasks.map(task => <BubbleTask key={task.id} task={task} />)}
            {filteredActiveTasks.length === 0 && activeTasks.length > 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm font-medium">
                    Hay tareas ocultas por el filtro de zoom o delegación.
                </div>
            )}
          </div>
        )}

        {/* VISTA LISTA */}
        {viewMode === 'list' && (
          <div className="h-full overflow-y-auto p-6 pt-20 pb-24 bg-gray-50/50">
            <div className="max-w-3xl mx-auto space-y-8">
              {['q1', 'q2', 'q3', 'q4'].map(q => {
                const qTasks = filteredActiveTasks.filter(t => getQuadrant(t) === q);
                qTasks.sort((a, b) => getDaysRemaining(a.deadline) - getDaysRemaining(b.deadline));
                if (qTasks.length === 0) return null;
                const style = QUADRANT_CONFIG[q];

                return (
                  <div key={q} className="animate-in slide-in-from-bottom-4 duration-500">
                    <h3 className={`flex items-center justify-between text-base font-bold mb-3 pb-2 border-b-2 ${style.border} ${style.text} tracking-wider uppercase`}>
                      <div className="flex items-center gap-2"><span className="text-2xl">{style.emoji}</span> {style.label}</div>
                      <span className="text-xs bg-white px-2 py-1 rounded-full border shadow-sm text-slate-500 font-mono">{qTasks.length}</span>
                    </h3>
                    <div className="space-y-3">
                      {qTasks.map(t => {
                        const days = getDaysRemaining(t.deadline);
                        return (
                          <div key={t.id} className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center justify-between group hover:shadow-md transition-all">
                            <div className="flex-1 min-w-0 pr-4">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-bold text-slate-800 text-sm truncate">{t.title}</span>
                                {t.size > 7 && <span className="text-[9px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded uppercase font-bold tracking-wide border border-gray-200">Grande</span>}
                              </div>
                              <div className="flex items-center gap-4 text-xs text-slate-400 font-mono">
                                <span className={`flex items-center gap-1 ${days < 0 ? 'text-red-500 font-bold' : ''}`}><CalendarIcon size={12}/> {days < 0 ? `${days}d` : days === 0 ? 'Hoy' : `${days}d`}</span>
                                <span className="flex items-center gap-1"><Clock size={12}/> {t.useChecklist ? `${Math.round((t.subtasks.filter(s=>s.done).length / (t.subtasks.length || 1)) * 100)}%` : `${t.progress}%`}</span>
                                {t.delegatedTo && <span className="flex items-center gap-1 text-orange-400"><User size={12}/> {t.delegatedTo}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button onClick={() => toggleComplete(t.id)} className="p-2 rounded-full border border-green-200 text-green-600 hover:bg-green-50"><CheckCircle2 size={18}/></button>
                              <button onClick={() => openEditModal(t)} className="p-2 rounded-full border border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-blue-500"><Edit2 size={16}/></button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VISTA HISTORIAL */}
        {viewMode === 'history' && (
          <div className="h-full overflow-y-auto p-6 pt-20 pb-24 bg-slate-50">
            <div className="max-w-2xl mx-auto">
              <h2 className="text-sm font-bold text-slate-400 mb-4 uppercase tracking-widest border-b pb-2">Completadas ({completedTasks.length})</h2>
              {completedTasks.map(t => (
                <div key={t.id} className="bg-slate-100 p-4 rounded-lg flex items-center justify-between mb-2 opacity-60 hover:opacity-100">
                  <span className="line-through text-slate-500">{t.title}</span>
                  <div className="flex gap-2">
                    <button onClick={() => toggleComplete(t.id)} className="text-blue-500 hover:bg-blue-100 p-1 rounded"><RotateCcw size={18}/></button>
                    <button onClick={() => handleDelete(t.id)} className="text-red-400 hover:bg-red-100 p-1 rounded"><Trash2 size={18}/></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* --- MODAL EDICIÓN --- */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl overflow-y-auto max-h-[90vh]">
            <h2 className="font-black text-slate-800 text-xl mb-4">{editingId ? 'Editar' : 'Nueva'} Misión</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Qué hacer</label>
                <input autoFocus type="text" value={formData.title} onChange={(e) => setFormData({...formData, title: e.target.value})} className="w-full p-3 bg-slate-50 rounded-xl text-lg font-bold border-b-2 border-slate-200 outline-none" placeholder="Nombre..." />
              </div>
              
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-xl">
                <div>
                  <label className="text-[10px] font-bold text-purple-500 uppercase flex justify-between">Importancia <span>{formData.importance}%</span></label>
                  <input type="range" min="0" max="100" value={formData.importance} onChange={(e) => setFormData({...formData, importance: Number(e.target.value)})} className="w-full h-2 bg-purple-100 rounded-lg accent-purple-600 mt-1" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase flex justify-between">Esfuerzo <span>{getSizeLabel(formData.size)}</span></label>
                  <input type="range" min="1" max="10" step="1" value={formData.size} onChange={(e) => setFormData({...formData, size: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg accent-slate-600 mt-1" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Límite</label>
                  <input type="date" value={formData.deadline} onChange={(e) => setFormData({...formData, deadline: e.target.value})} className="w-full p-2 bg-slate-50 rounded-lg text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Recurrencia</label>
                  <select value={formData.recurrence} onChange={(e) => setFormData({...formData, recurrence: e.target.value})} className="w-full p-2 bg-slate-50 rounded-lg text-sm">
                    <option value="none">Una vez</option>
                    <option value="daily">Diaria</option>
                    <option value="weekly">Semanal</option>
                    <option value="monthly">Mensual</option>
                    <option value="completion">Al terminar</option>
                  </select>
                </div>
              </div>

              {/* SECCIÓN PROGRESO */}
              <div className="bg-slate-50 p-3 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">Modo de Progreso</span>
                  <button onClick={() => setFormData({...formData, useChecklist: !formData.useChecklist})} className="text-xs bg-white border px-2 py-1 rounded shadow-sm text-indigo-600 font-bold">{formData.useChecklist ? 'Cambiar a Manual' : 'Usar Lista'}</button>
                </div>
                {formData.useChecklist ? (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input type="text" value={newSubtaskText} onChange={(e) => setNewSubtaskText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSubtask()} className="flex-1 p-2 border rounded-lg text-sm" placeholder="Añadir paso..." />
                      <button onClick={addSubtask} className="text-indigo-600"><PlusCircle size={24}/></button>
                    </div>
                    <div className="max-h-32 overflow-y-auto space-y-1 custom-scrollbar">
                      {formData.subtasks.map(sub => (
                        <div key={sub.id} className="flex items-center gap-2 bg-white p-2 rounded border border-slate-100">
                          <input type="checkbox" checked={sub.done} onChange={() => toggleSubtask(sub.id)} className="accent-indigo-500 w-4 h-4" />
                          <span className={`flex-1 text-xs ${sub.done ? 'line-through text-slate-400' : 'text-slate-700'}`}>{sub.text}</span>
                          <button onClick={() => removeSubtask(sub.id)} className="text-red-300 hover:text-red-500"><MinusCircle size={16}/></button>
                        </div>
                      ))}
                    </div>
                    <div className="text-right text-xs font-mono font-bold text-indigo-600">{formData.progress}%</div>
                  </div>
                ) : (
                  <>
                    <input type="range" min="0" max="100" value={formData.progress} onChange={(e) => setFormData({...formData, progress: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg accent-indigo-500" />
                    <div className="text-right text-xs font-mono">{formData.progress}%</div>
                  </>
                )}
              </div>

              <div className="space-y-2 border-t pt-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1"><User size={12}/> Delegar a</label>
                <input type="text" value={formData.delegatedTo} onChange={(e) => setFormData({...formData, delegatedTo: e.target.value})} className="w-full p-2 bg-orange-50/50 border border-orange-100 rounded-lg text-sm text-orange-800" placeholder="Nombre..." />
                {formData.delegatedTo && (
                  <div className="grid grid-cols-2 gap-2 animate-in slide-in-from-top-2 fade-in duration-200">
                    <div className="col-span-1"><label className="text-[9px] font-bold text-orange-400 uppercase flex items-center gap-1 mb-1"><CalendarClock size={10}/> Fecha</label><input type="date" value={formData.delegatedDate} onChange={(e) => setFormData({...formData, delegatedDate: e.target.value})} className="w-full p-1.5 bg-orange-50/50 border border-orange-100 rounded text-xs" /></div>
                    <div className="col-span-2"><label className="text-[9px] font-bold text-orange-400 uppercase flex items-center gap-1 mb-1"><MessageSquare size={10}/> Comentario</label><input type="text" value={formData.delegatedNote} onChange={(e) => setFormData({...formData, delegatedNote: e.target.value})} className="w-full p-2 bg-orange-50/50 border border-orange-100 rounded-lg text-xs italic" placeholder="Nota..." /></div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-2"><button onClick={closeModal} className="flex-1 py-3 rounded-xl text-slate-500 font-bold bg-slate-100">Cancelar</button><button onClick={handleSaveTask} className="flex-[2] bg-slate-900 text-white font-bold py-3 rounded-xl shadow-lg">Guardar</button></div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL SYNC Y CONFIG --- */}
      {isSyncModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl text-center">
            <Cloud size={40} className="mx-auto text-blue-500 mb-2"/>
            <h2 className="font-bold text-lg">Sincronización</h2>
            {syncId ? (
               <div className="my-4 p-4 bg-green-50 rounded-xl border border-green-100"><p className="text-green-800 font-mono text-xl">{syncId}</p><button onClick={() => { setSyncId(''); localStorage.removeItem('matriz_sync_id'); }} className="text-xs text-red-500 underline mt-2">Desconectar</button></div>
            ) : (
              <div className="my-4"><input type="text" value={tempSyncId} onChange={(e) => setTempSyncId(e.target.value)} className="w-full p-3 bg-slate-50 border rounded-lg text-center font-mono uppercase" placeholder="NOMBRE-CLAVE" /><button onClick={() => { setSyncId(tempSyncId.trim().toUpperCase()); setIsSyncModalOpen(false); }} className="w-full bg-blue-600 text-white font-bold py-2 rounded-lg mt-2 shadow">Conectar</button></div>
            )}
            <button onClick={() => setIsSyncModalOpen(false)} className="text-slate-400 text-sm">Cerrar</button>
          </div>
        </div>
      )}
      
      {isConfigOpen && (
        <div className="absolute top-20 right-4 z-50 w-72 bg-white p-5 rounded-xl shadow-xl border border-slate-100 animate-in slide-in-from-top-2">
          <h3 className="text-xs font-bold text-slate-400 uppercase mb-4">Ajustes del Radar</h3>
          <div className="space-y-4">
            <div><label className="text-xs font-bold block mb-1">Límite Días (Urgencia)</label><input type="range" min="0" max="30" value={config.daysThreshold} onChange={(e) => saveData(null, {...config, daysThreshold: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-800"/><div className="text-right text-xs font-mono">{config.daysThreshold}d</div></div>
            <div><label className="text-xs font-bold block mb-1">Límite Importancia</label><input type="range" min="0" max="100" value={config.importanceThreshold} onChange={(e) => saveData(null, {...config, importanceThreshold: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-800"/><div className="text-right text-xs font-mono">{config.importanceThreshold}%</div></div>
            
            {/* NUEVOS AJUSTES V6 */}
            <div><label className="text-xs font-bold block mb-1">Escala de Tiempo (Zoom X)</label><input type="range" min="3" max="90" value={config.urgencyMaxDays} onChange={(e) => saveData(null, {...config, urgencyMaxDays: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-800"/><div className="text-right text-xs font-mono">{config.urgencyMaxDays}d visualizados</div></div>
            <div><label className="text-xs font-bold block mb-1">Tamaño Máx. Bola</label><input type="range" min="60" max="200" value={config.maxBubbleSize} onChange={(e) => saveData(null, {...config, maxBubbleSize: Number(e.target.value)})} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-800"/><div className="text-right text-xs font-mono">{config.maxBubbleSize}px</div></div>
            
            {/* FILTRO DELEGACIÓN */}
            <div>
                <label className="text-xs font-bold block mb-2">Mostrar Tareas</label>
                <div className="flex bg-slate-100 rounded-lg p-1 gap-1">
                    <button onClick={() => saveData(null, {...config, delegationFilter: 'all'})} className={`flex-1 text-xs py-1.5 rounded font-medium transition-colors ${config.delegationFilter === 'all' ? 'bg-white shadow text-slate-800' : 'text-slate-400 hover:bg-slate-200'}`}>Todas</button>
                    <button onClick={() => saveData(null, {...config, delegationFilter: 'mine'})} className={`flex-1 text-xs py-1.5 rounded font-medium transition-colors ${config.delegationFilter === 'mine' ? 'bg-white shadow text-slate-800' : 'text-slate-400 hover:bg-slate-200'}`}>Mías</button>
                    <button onClick={() => saveData(null, {...config, delegationFilter: 'delegated'})} className={`flex-1 text-xs py-1.5 rounded font-medium transition-colors ${config.delegationFilter === 'delegated' ? 'bg-white shadow text-slate-800' : 'text-slate-400 hover:bg-slate-200'}`}>Deleg.</button>
                </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;