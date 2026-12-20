import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";

import { FileText, LoaderCircle, CheckCircle2 } from "lucide-react";

import "./filepond.css";


const ACCEPTED_FILE_TYPES = {
    "application/pdf": [".pdf"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
};


const FILE_ERROR_MESSAGES = {
    "file-invalid-type": {
        main: "Invalid File Type",
        sub: "Please select a PDF or DOCX file.",
    },
    "file-too-large": (maxFileSizeMB) => ({
        main: "File Too Large",
        sub: `Please select a file under ${maxFileSizeMB} MB.`,
    }),
    "too-many-files": (count) => ({
        main: "Multiple Files",
        sub: "Please select only one file.",
        countText: `${count} files selected.`,
    }),
};


function SyllabusFilePicker({
    onFileSelect,
    maxFileSizeMB = 10,
    status = "idle",
    refreshNum = 0,
}) {
    if (typeof onFileSelect !== "function") {
        throw new Error("FileUpload requires an onFileSelect callback.");
    }

    const [selectedFile, setSelectedFile] = useState(null);
    const [fileError, setFileError] = useState(null);

    const maxFileSize = maxFileSizeMB * 1024 * 1024;


    useEffect(() => {
        setSelectedFile(null);
        setFileError(null);
    }, [refreshNum]);


    function handleDrop(acceptedFiles, fileRejections) {
        if (fileRejections.length > 0) {
            const isMultipleFiles = (acceptedFiles.length + fileRejections.length > 1);

            const isInvalidType = fileRejections[0].errors.some(
                (error) => error.code === "file-invalid-type"
            );

            const isTooLarge = fileRejections[0].errors.some(
                (error) => error.code === "file-too-large"
            );

            let errorMessage;

            if (isMultipleFiles) {
                errorMessage = FILE_ERROR_MESSAGES["too-many-files"](
                    acceptedFiles.length + fileRejections.length
                );

                setSelectedFile(null);
            } else if (isInvalidType) {
                errorMessage = FILE_ERROR_MESSAGES["file-invalid-type"];

                setSelectedFile(fileRejections[0].file);
            } else if (isTooLarge) {
                errorMessage = FILE_ERROR_MESSAGES["file-too-large"](
                    maxFileSizeMB
                );

                setSelectedFile(fileRejections[0].file);
            }

            setFileError(errorMessage);
            onFileSelect(null, errorMessage);

            return;
        }

        const file = acceptedFiles[0] ?? null;

        setSelectedFile(file);
        setFileError(null);

        onFileSelect(file, null);
    }


    const {
        getRootProps,
        getInputProps,
        isDragActive,
    } = useDropzone({
        onDrop: handleDrop,
        accept: ACCEPTED_FILE_TYPES,
        maxSize: maxFileSize,
        maxFiles: 1,
        multiple: false,
    });


    // Render JSX
    function renderIdle() {
        return (
            <div
                {...getRootProps()}
                className={`
                    flex aspect-[2/1] w-full cursor-pointer
                    flex-col items-center justify-center gap-3
                    border bg-muted/50 p-4
                    transition-colors
                    ${isDragActive
                        ? "border-primary bg-muted"
                        : "border-dashed hover:bg-muted"
                    }
                `}
            >
                <input {...getInputProps()} />

                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="36"
                    height="36"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                </svg>

                <span className="text-sm text-center">
                    {isDragActive
                        ? "Drop your syllabus here"
                        : (
                            <>
                                Drag & Drop your syllabus or{" "}
                                <span className="font-medium underline">
                                    Browse
                                </span>
                            </>
                        )
                    }
                </span>

                <span className="text-xs text-muted-foreground">
                    PDF or DOCX · Max {maxFileSizeMB} MB
                </span>
            </div>
        );
    }


    function renderSelected() {
        function formatFileSize(bytes) {
            if (bytes < 1024 * 1024) {
                return `${Math.round(bytes / 1024)} KB`;
            }

            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        }

        const isTooManyFiles = fileError?.main === "Multiple Files";

        const mainText = isTooManyFiles
            ? fileError.main
            : selectedFile?.name;

        const subText = isTooManyFiles
            ? fileError.countText
            : selectedFile && formatFileSize(selectedFile.size);

        return (
            <div className="flex aspect-[2/1] w-full flex-col items-center justify-center border bg-muted/50 p-2">
                <div className="flex h-full w-full items-center justify-center">
                    <div className="flex max-h-[80%] w-[90%] min-w-0 items-center justify-center gap-3 rounded-md border-2 bg-muted p-2">
                        <FileText className="size-10 shrink-0 text-muted-foreground" />

                        <div className="min-w-0 flex-1">
                            <p className="max-w-full truncate text-sm font-medium">
                                {mainText}
                            </p>

                            <p className="text-xs text-muted-foreground">
                                {subText}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }


    function renderUploading() {
        return (
            <div className="flex aspect-[2/1] flex-col items-center justify-center gap-3 border bg-muted/50">
                <LoaderCircle className="size-12 animate-spin text-muted-foreground" />

                <p className="text-sm text-muted-foreground">
                    Uploading syllabus...
                </p>
            </div>
        );
    }


    function renderSuccess() {
        return (
            <div className="flex aspect-[2/1] flex-col items-center justify-center gap-3 border bg-muted/50">
                <CheckCircle2 className="size-16 animate-success-pop text-green-600" />

                <p className="text-sm font-medium">
                    Syllabus uploaded successfully!
                </p>
            </div>
        );
    }


    function render() {
        if (status === "selected" || status === "upload-error") {
            return renderSelected();
        } else if (status === "uploading") {
            return renderUploading();
        } else if (status === "success") {
            return renderSuccess();
        } else {
            return renderIdle();
        }
    }


    return (
        <div>
            {render()}
        </div>
    );
}

export default SyllabusFilePicker;
