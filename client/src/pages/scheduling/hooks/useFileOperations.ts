import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

interface UploadOptions {
  category?: string;
  description?: string;
  accessLevel?: string;
  tags?: string[];
}

export function useFileOperations(projectId: string | undefined, onSuccess?: () => void) {
  const uploadFileMutation = useMutation({
    mutationFn: async ({ files, options }: { files: File[]; options?: UploadOptions }) => {
      if (!projectId) throw new Error('No project');
      const formData = new FormData();
      for (const file of files) {
        formData.append('files', file);
      }
      if (options?.category) formData.append('category', options.category);
      if (options?.accessLevel) formData.append('accessLevel', options.accessLevel);
      if (options?.description) formData.append('description', options.description);
      if (options?.tags && options.tags.length > 0) formData.append('tags', options.tags.join(','));
      await api.post(`/api/projects/${projectId}/files`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      toast.success('文件上传成功');
      onSuccess?.();
    },
    onError: () => {
      toast.error('文件上传失败');
    },
  });

  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => {
      await api.delete(`/api/files/${fileId}`);
    },
    onSuccess: () => {
      toast.success('文件已删除');
      onSuccess?.();
    },
    onError: () => {
      toast.error('文件删除失败');
    },
  });

  const handleDownloadFile = async (fileId: string, originalName: string) => {
    try {
      const res = await api.get<ApiResponse<{ url: string }>>(`/api/files/${fileId}/url`);
      const url = res.data.data.url;
      const blobRes = await api.get(url, { responseType: 'blob' });
      const blob = blobRes.data as Blob;
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = originalName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
    } catch {
      toast.error('获取下载链接失败');
    }
  };

  return { uploadFileMutation, deleteFileMutation, handleDownloadFile };
}
