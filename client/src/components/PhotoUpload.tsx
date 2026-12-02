import { User, Camera, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { uploadEmployeePhoto } from '../api';

interface PhotoUploadProps {
  employeeId: string;
  currentPhotoUrl: string | null;
  onPhotoUpdated: (photoUrl: string) => void;
  size?: 'sm' | 'lg';
}

const PhotoUpload = ({ employeeId, currentPhotoUrl, onPhotoUpdated, size = 'lg' }: PhotoUploadProps) => {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Валідація
    if (!file.type.startsWith('image/')) {
      alert('Будь ласка, оберіть зображення');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Розмір файлу не повинен перевищувати 5 МБ');
      return;
    }

    setUploading(true);
    try {
      const response = await uploadEmployeePhoto(employeeId, file);
      onPhotoUpdated(response.data.photoUrl);
    } catch (error) {
      console.error('Failed to upload photo:', error);
      alert('Помилка завантаження фото');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="relative inline-block">
      <div
        className={`${size === 'sm' ? 'w-11 h-11' : 'w-24 h-24'} bg-surface-3 text-subtle rounded-full flex items-center justify-center overflow-hidden ring-1 ring-line`}
      >
        {currentPhotoUrl ? (
          <img
            src={currentPhotoUrl}
            alt="Фото працівника"
            className="w-full h-full object-cover"
          />
        ) : (
          <User className={size === 'sm' ? 'w-5 h-5' : 'w-10 h-10'} aria-hidden />
        )}
      </div>
      <label
        htmlFor={`photo-upload-${employeeId}`}
        title="Завантажити фото"
        className={`absolute -bottom-0.5 -right-0.5 bg-primary text-white rounded-full cursor-pointer hover:bg-primary-hover transition-colors ring-2 ring-surface ${size === 'sm' ? 'p-1' : 'p-2'}`}
      >
        {uploading ? (
          <Loader2 className={`${size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} animate-spin`} aria-hidden />
        ) : (
          <Camera className={size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} aria-hidden />
        )}
        <span className="sr-only">Завантажити фото</span>
        <input
          id={`photo-upload-${employeeId}`}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          disabled={uploading}
        />
      </label>
    </div>
  );
};

export default PhotoUpload;
