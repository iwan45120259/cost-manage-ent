import { Resend } from 'resend';
import NewUserAdminEmail from '@/emails/NewUserAdminEmail';
import UserApprovedEmail from '@/emails/UserApprovedEmail';
import PayoutAlertEmail from '@/emails/PayoutAlertEmail';
import PayoutCompletedEmail from '@/emails/PayoutCompletedEmail';
import * as React from 'react';

import { NextResponse } from 'next/server';

export async function POST(request: Request) {
    try {
        const apiKey = process.env.RESEND_API_KEY;

        if (!apiKey) {
            console.error("Email API Route: RESEND_API_KEY is missing");
            return NextResponse.json({
                error: "Configuration Error",
                message: "RESEND_API_KEY is not set in environment variables."
            }, { status: 500 });
        }

        const resend = new Resend(apiKey);
        const { to, type, payload } = await request.json();

        let emailComponent;
        let subject;

        switch (type) {
            case 'new-user-admin':
                emailComponent = React.createElement(NewUserAdminEmail, {
                    userEmail: payload.userEmail,
                    userName: payload.userName
                });
                subject = `มีผู้ใช้งานใหม่ลงทะเบียน: ${payload.userName}`;
                break;

            case 'user-approved':
                emailComponent = React.createElement(UserApprovedEmail, {
                    userName: payload.userName
                });
                subject = 'บัญชีของคุณได้รับการอนุมัติแล้ว! 🎉';
                break;

            case 'payout-alert':
                emailComponent = React.createElement(PayoutAlertEmail, {
                    projectName: payload.projectName,
                    payoutSummary: payload.payoutSummary,
                    payoutCount: payload.payoutCount,
                    totalAmount: payload.totalAmount
                });
                subject = `💰 มีรายการเบิกจ่ายใหม่: ${payload.projectName}`;
                break;

            case 'payout-completed':
                emailComponent = React.createElement(PayoutCompletedEmail, {
                    userName: payload.userName,
                    projectName: payload.projectName,
                    amount: payload.amount,
                    slipUrl: payload.slipUrl
                });
                subject = `✅ โอนเงินสำเร็จ: ${payload.projectName}`;
                break;

            default:
                return NextResponse.json({ error: 'Invalid email type' }, { status: 400 });
        }

        let html;
        try {
            const { renderToStaticMarkup } = await import('react-dom/server');
            html = renderToStaticMarkup(emailComponent as React.ReactElement);
            // Add Doctype for better email compatibility
            html = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">${html}`;
        } catch (renderError: any) {
            console.error("Email API Route: Rendering failed!", renderError);
            return NextResponse.json({
                error: "Rendering Error",
                message: renderError.message,
            }, { status: 500 });
        }

        const { data, error } = await resend.emails.send({
            from: 'SOM KROB KID <noreply@som-krob-kid.com>',
            to: [to],
            subject: subject,
            html: html,
        });

        if (error) {
            console.error("Email API Route: Resend error:", error);
            return NextResponse.json({ error }, { status: 500 });
        }

        console.log("Email API Route: Email sent successfully (Plain HTML)");
        return NextResponse.json(data || { success: true });
    } catch (err: any) {
        console.error("Email API Route: Fatal error:", err);
        return NextResponse.json({
            error: err.message || "Unknown server error",
            stack: err.stack
        }, { status: 500 });
    }
}
