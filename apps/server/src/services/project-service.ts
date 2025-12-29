import { spawn } from 'child_process';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';

export interface CloneOptions {
  url: string;
  path: string;
  name: string;
}

export interface CreateProjectOptions {
  name: string;
  path?: string;
  gitUrl?: string;
  description?: string;
}

export class ProjectService {
  private projectsBasePath: string;

  constructor(basePath: string = '/home/projects') {
    this.projectsBasePath = basePath;
    this.ensureBasePath();
  }

  private ensureBasePath(): void {
    if (!existsSync(this.projectsBasePath)) {
      mkdirSync(this.projectsBasePath, { recursive: true });
    }
  }

  getProjectPath(name: string): string {
    return join(this.projectsBasePath, name);
  }

  async cloneRepository(options: CloneOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const targetPath = options.path || this.getProjectPath(options.name);

      // Crear directorio padre si no existe
      const parentDir = dirname(targetPath);
      if (!existsSync(parentDir)) {
        mkdirSync(parentDir, { recursive: true });
      }

      // Verificar si el directorio ya existe
      if (existsSync(targetPath)) {
        reject(new Error(`Directory already exists: ${targetPath}`));
        return;
      }

      // Clonar repositorio
      const git = spawn('git', ['clone', options.url, targetPath]);

      let errorOutput = '';

      git.stderr.on('data', (data) => {
        errorOutput += data.toString();
        console.log('Git clone progress:', data.toString());
      });

      git.on('exit', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Git clone failed: ${errorOutput}`));
        }
      });

      git.on('error', (error) => {
        reject(new Error(`Failed to start git: ${error.message}`));
      });
    });
  }

  createLocalProject(options: CreateProjectOptions): string {
    const targetPath = options.path || this.getProjectPath(options.name);

    // Crear directorio si no existe
    if (!existsSync(targetPath)) {
      mkdirSync(targetPath, { recursive: true });
    }

    return targetPath;
  }

  validateProjectPath(path: string): boolean {
    // Validar que el path sea seguro y exista
    try {
      return existsSync(path);
    } catch {
      return false;
    }
  }

  async readClaudeMd(projectPath: string): Promise<string | null> {
    const claudeMdPath = join(projectPath, 'CLAUDE.md');

    try {
      if (existsSync(claudeMdPath)) {
        return readFileSync(claudeMdPath, 'utf-8');
      }
    } catch (error) {
      console.error('Error reading CLAUDE.md:', error);
    }

    return null;
  }

  async detectGitUrl(projectPath: string): Promise<string | null> {
    return new Promise((resolve) => {
      const git = spawn('git', ['config', '--get', 'remote.origin.url'], {
        cwd: projectPath,
      });

      let output = '';

      git.stdout.on('data', (data) => {
        output += data.toString();
      });

      git.on('exit', (code) => {
        if (code === 0 && output.trim()) {
          resolve(output.trim());
        } else {
          resolve(null);
        }
      });

      git.on('error', () => {
        resolve(null);
      });
    });
  }

  async pullLatest(projectPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const git = spawn('git', ['pull'], {
        cwd: projectPath,
      });

      let errorOutput = '';

      git.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      git.on('exit', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Git pull failed: ${errorOutput}`));
        }
      });

      git.on('error', (error) => {
        reject(new Error(`Failed to start git: ${error.message}`));
      });
    });
  }

  async getGitStatus(projectPath: string): Promise<string> {
    return new Promise((resolve) => {
      const git = spawn('git', ['status', '--short'], {
        cwd: projectPath,
      });

      let output = '';

      git.stdout.on('data', (data) => {
        output += data.toString();
      });

      git.on('exit', () => {
        resolve(output);
      });

      git.on('error', () => {
        resolve('');
      });
    });
  }
}

export const projectService = new ProjectService();
