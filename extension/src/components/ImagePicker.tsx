import { useRef } from 'react';
import { MAX_IMAGE_BYTES } from '../shared/constants';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type AllowedImageMimeType,
  type ImageAttachment,
} from '../shared/types';

interface ImagePickerProps {
  image: ImageAttachment | null;
  onSelect: (image: ImageAttachment | null) => void;
  onError: (msg: string | null) => void;
}

export function ImagePicker({ image, onSelect, onError }: ImagePickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMimeType)) {
      onError('Unsupported image format. Use PNG, JPEG, WebP, or GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onError(`Image is too large. Maximum allowed size is ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        onError('Failed to read image data.');
        return;
      }
      onError(null);
      onSelect({
        mimeType: file.type as AllowedImageMimeType,
        data: dataUrl.slice(commaIdx + 1),
        previewUrl: dataUrl,
        sizeBytes: file.size,
        name: file.name,
      });
    };
    reader.onerror = () => onError('Failed to read selected image file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="sg-image-picker">
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
        className="sg-sr-only"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!image ? (
        <button
          type="button"
          className="sg-btn-ghost"
          onClick={() => inputRef.current?.click()}
        >
          Attach image
        </button>
      ) : (
        <div className="sg-image-preview">
          <img src={image.previewUrl} alt="Attached question preview" />
          <div className="sg-image-info">
            <span className="sg-image-name" title={image.name}>
              {image.name}
            </span>
            <span className="sg-image-size">{Math.ceil(image.sizeBytes / 1024)} KB · in memory only</span>
          </div>
          <button
            type="button"
            className="sg-btn-xs sg-btn-danger-ghost"
            onClick={() => onSelect(null)}
            aria-label="Remove attached image"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
