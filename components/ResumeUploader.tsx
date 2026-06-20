"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, FileText, AlertCircle, Loader2 } from "lucide-react";

interface ResumeUploaderProps {
  onTextExtracted: (text: string) => void;
}

export default function ResumeUploader({ onTextExtracted }: ResumeUploaderProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filename, setFilename] = useState<string | null>(null);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      setLoading(true);
      setError(null);
      setFilename(file.name);

      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("/api/upload-resume", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
          setError(data.error || "Failed to parse file. Please paste your resume text instead.");
          return;
        }

        if (data.text && data.text.trim().length > 0) {
          onTextExtracted(data.text);
        } else {
          setError("No text could be extracted. Please paste your resume text instead.");
        }
      } catch (err) {
        setError("Upload failed. Please paste your resume text instead.");
      } finally {
        setLoading(false);
      }
    },
    [onTextExtracted]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "text/plain": [".txt"],
    },
    maxFiles: 1,
  });

  return (
    <div className="space-y-3">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
          isDragActive
            ? "border-indigo-500 bg-indigo-500/10"
            : "border-gray-700 hover:border-gray-600 hover:bg-white/5"
        }`}
      >
        <input {...getInputProps()} />
        {loading ? (
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
            <p className="text-sm text-gray-400">Parsing {filename}...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <Upload className="w-8 h-8 text-gray-500" />
            <p className="text-sm text-gray-400">
              {isDragActive ? "Drop your resume here" : "Drag & drop PDF/DOCX or click to browse"}
            </p>
            <p className="text-xs text-gray-600">Optional — you can also paste text below</p>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {filename && !error && !loading && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-green-500/10 border border-green-500/20">
          <FileText className="w-4 h-4 text-green-400" />
          <p className="text-sm text-green-300">Extracted text from {filename}</p>
        </div>
      )}
    </div>
  );
}
