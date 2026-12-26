import { Button } from "@/shadcn/ui/button";
import { DialogFooter } from "@/shadcn/ui/dialog";

import SyllabusFilePicker from "./SyllabusFilePicker";
import { useState } from "react";


function SyllabusUpload({
    selectedFile,
    onFileSelect,
    maxFileSizeMB,
    status,
    errorMessage,
    onConfirm,
}) {
    const [refreshNum, setRefreshNum] = useState(0)


    function renderFooterContent() {
        function renderDiscardButton() {
            return (
                <Button 
                    className="w-30"
                    variant="outline"
                    onClick={() => {
                        onFileSelect(null, null);
                        setRefreshNum((current) => current + 1);
                    }}
                >
                    Discard
                </Button>
            )
        }

        if (status === "success") {
            return (
                <span>
                    You're all set! You may now close this window.
                </span>
            );
        }

        if (status === "uploading" || status === "finalizing") {
            return (
                <Button className="w-30" disabled>
                    Uploading...
                </Button>
            );
        }

        if (errorMessage != null) {
            return (
                <div className="flex w-full items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-col text-left">
                        <span className="text-destructive">
                            {errorMessage.main}
                        </span>

                        {errorMessage.sub && (
                            <span className="text-sm text-muted-foreground">
                                {errorMessage.sub}
                            </span>
                        )}
                    </div>

                    {renderDiscardButton()}
                </div>
            );
        }

        if (selectedFile) {
            return (
                <div className="flex shrink-0 gap-2">
                    {renderDiscardButton()}

                    <Button 
                        className="w-30"
                        onClick={onConfirm}
                    >
                        Confirm Upload
                    </Button>
                </div>
            );
        }

        return (
            <span>
                Select a PDF or DOCX file before confirming the upload.
            </span>
        );
    }

    return (
        <>
            <div className="max-w-full overflow-hidden">
                <SyllabusFilePicker
                    onFileSelect={onFileSelect}
                    maxFileSizeMB={maxFileSizeMB}
                    status={status}
                    refreshNum={refreshNum}
                />
            </div>

            <DialogFooter className="flex items-center justify-center h-14 p-3">
                {renderFooterContent()}
            </DialogFooter>
        </>
    );
}

export default SyllabusUpload;
