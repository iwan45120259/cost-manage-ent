import {
    Body,
    Container,
    Head,
    Heading,
    Html,
    Preview,
    Section,
    Text,
    Button,
} from "@react-email/components";
import * as React from "react";

interface PayoutCompletedEmailProps {
    userName?: string;
    projectName: string;
    amount: number;
    slipUrl?: string;
}

export const PayoutCompletedEmail = ({
    userName = "User",
    projectName,
    amount,
    slipUrl,
}: PayoutCompletedEmailProps) => (
    <Html>
        <Head />
        <Preview>รายการโอนเงินของคุณเสร็จสมบูรณ์แล้ว! 💸</Preview>
        <Body style={main}>
            <Container style={container}>
                <Heading style={h1}>โอนเงินเรียบร้อยแล้ว! 💸</Heading>
                <Text style={text}>
                    สวัสดีครับคุณ <strong>{userName}</strong> รายการโอนเงินจากโปรเจกต์ <strong>{projectName}</strong> มียอดเงินจำนวน <strong>{amount.toLocaleString()} บาท</strong> ได้ดำเนินการโอนเรียบร้อยแล้วครับ
                </Text>

                {slipUrl && (
                    <Section style={btnContainer}>
                        <Button
                            style={button}
                            href={slipUrl}
                        >
                            ดูสลิปการโอนเงิน
                        </Button>
                    </Section>
                )}

                <Section style={btnContainer}>
                    <Button
                        style={secondaryButton}
                        href={`${process.env.NEXT_PUBLIC_BASE_URL}/project-view?id=${projectName}`}
                    >
                        ดูรายละเอียดโปรเจกต์
                    </Button>
                </Section>

                <Text style={footer}>
                    ขอบพระคุณที่ร่วมงานกับเราครับ<br />
                    ระบบ Cost Management
                </Text>
            </Container>
        </Body>
    </Html>
);

export default PayoutCompletedEmail;

const main = {
    backgroundColor: "#f6f9fc",
    fontFamily:
        '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
    backgroundColor: "#ffffff",
    margin: "0 auto",
    padding: "20px 0 48px",
    marginBottom: "64px",
};

const h1 = {
    color: "#1e293b",
    fontSize: "24px",
    fontWeight: "bold",
    textAlign: "center" as const,
    margin: "30px 0",
};

const text = {
    color: "#334155",
    fontSize: "16px",
    lineHeight: "26px",
    textAlign: "center" as const,
    padding: "0 48px",
};

const btnContainer = {
    textAlign: "center" as const,
    marginTop: "24px",
};

const button = {
    backgroundColor: "#10b981",
    borderRadius: "8px",
    color: "#fff",
    fontSize: "16px",
    fontWeight: "bold",
    textDecoration: "none",
    textAlign: "center" as const,
    display: "block",
    padding: "12px 24px",
    margin: "0 48px",
};

const secondaryButton = {
    backgroundColor: "#6366f1",
    borderRadius: "8px",
    color: "#fff",
    fontSize: "14px",
    fontWeight: "bold",
    textDecoration: "none",
    textAlign: "center" as const,
    display: "block",
    padding: "10px 20px",
    margin: "0 48px",
};

const footer = {
    color: "#8898aa",
    fontSize: "12px",
    lineHeight: "16px",
    textAlign: "center" as const,
    marginTop: "48px",
};
