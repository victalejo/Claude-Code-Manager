'use client';

import { useState } from 'react';
import { X, FolderPlus, GitBranch } from 'lucide-react';
import { api } from '@/lib/api';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function NewProjectModal({
  isOpen,
  onClose,
  onSuccess,
}: NewProjectModalProps) {
  const [mode, setMode] = useState<'local' | 'git'>('local');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [gitUrl, setGitUrl] = useState('');
  const [path, setPath] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('El nombre del proyecto es requerido');
      return;
    }

    if (mode === 'git' && !gitUrl.trim()) {
      setError('La URL de Git es requerida');
      return;
    }

    setIsCreating(true);

    try {
      await api.createProject({
        name: name.trim(),
        description: description.trim() || undefined,
        gitUrl: mode === 'git' ? gitUrl.trim() : undefined,
        path: path.trim() || undefined,
      });

      // Resetear form
      setName('');
      setDescription('');
      setGitUrl('');
      setPath('');
      setMode('local');

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al crear proyecto');
    } finally {
      setIsCreating(false);
    }
  };

  const handleClose = () => {
    if (!isCreating) {
      setError('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-lg">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold">Nuevo Proyecto</h2>
          <button
            onClick={handleClose}
            disabled={isCreating}
            className="rounded-md p-1 hover:bg-accent disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="mb-6 flex gap-2">
          <button
            onClick={() => setMode('local')}
            disabled={isCreating}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md border px-4 py-3 transition-colors ${
              mode === 'local'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:bg-accent'
            }`}
          >
            <FolderPlus className="h-5 w-5" />
            <span className="font-medium">Proyecto Local</span>
          </button>
          <button
            onClick={() => setMode('git')}
            disabled={isCreating}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md border px-4 py-3 transition-colors ${
              mode === 'git'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border hover:bg-accent'
            }`}
          >
            <GitBranch className="h-5 w-5" />
            <span className="font-medium">Clonar Repositorio</span>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="mb-1 block text-sm font-medium"
            >
              Nombre del Proyecto *
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isCreating}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
              placeholder="mi-proyecto"
              required
            />
          </div>

          {mode === 'git' && (
            <div>
              <label
                htmlFor="gitUrl"
                className="mb-1 block text-sm font-medium"
              >
                URL del Repositorio Git *
              </label>
              <input
                id="gitUrl"
                type="text"
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                disabled={isCreating}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                placeholder="https://github.com/user/repo.git"
                required={mode === 'git'}
              />
            </div>
          )}

          {mode === 'local' && (
            <div>
              <label
                htmlFor="path"
                className="mb-1 block text-sm font-medium"
              >
                Ruta Personalizada (opcional)
              </label>
              <input
                id="path"
                type="text"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                disabled={isCreating}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                placeholder="/home/projects/my-project"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Dejar vacío para usar por defecto: /home/projects/{name}
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="description"
              className="mb-1 block text-sm font-medium"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isCreating}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
              placeholder="Una breve descripción de tu proyecto"
              rows={3}
            />
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isCreating}
              className="flex-1 rounded-md border border-border px-4 py-2 hover:bg-accent disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="flex-1 rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {isCreating ? 'Creando...' : mode === 'git' ? 'Clonar' : 'Crear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
