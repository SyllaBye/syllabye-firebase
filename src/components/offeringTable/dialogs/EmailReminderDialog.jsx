import { useState, useEffect } from "react";

import { Button } from "@/shadcn/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shadcn/ui/dialog";


function EmailReminderDialog({ offering, onClose }) {

    
    return (
        <Dialog
            open={true}
            onOpenChange={onClose}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Send Email Reminder</DialogTitle>
                    <DialogDescription className="block">
                        Send a reminder email to the professor assigned to this course offering.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <p>THIS FEATURE IS A WORK IN PROGRESS AND WILL BE COMPLETE BEFORE THE BEGINING OF SPRINT 2027</p>
                </div>
            </DialogContent>
        </Dialog>
    );
}


export default EmailReminderDialog;
