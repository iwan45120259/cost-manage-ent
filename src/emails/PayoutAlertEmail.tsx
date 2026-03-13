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

interface PayoutAlertEmailProps {
    projectName?: string;
    payoutSummary?: string;
    payoutCount?: number;
    totalAmount?: number;
}

export const PayoutAlertEmail = ({
    projectName = "Project Name",
    payoutSummary = "",
    payoutCount = 0,
    totalAmount = 0,
}: PayoutAlertEmailProps) => (
    <Html>
        <Head />
        <Preview>💰 มีรายการเบิกจ่ายใหม่ (Pending Payout) ในระบบ: {projectName}</Preview>
        <Body style={main}>
            <Container style={container}>
                <Heading style={h1}>แจ้งเตือนรายการเบิกจ่ายใหม่ 💸</Heading>
                <Text style={text}>
                    มีรายการเบิกจ่ายใหม่ที่รอการตรวจสอบและดำเนินการ ในโปรเจกต์: <strong>{projectName}</strong>
                </Text>

                <Section style={section}>
                    <Text style={details}>
                        <strong>จำนวนรายการ:</strong> {payoutCount} รายการ
                    </Text>
                    <Text style={details}>
                        <strong>ยอดรวมทั้งหมด:</strong> {totalAmount.toLocaleString()} บาท
                    </Text>
                    <Text style={details}>
                        <strong>สรุปรายการ:</strong>
                    </Text>
                    <Text style={summaryBox}>
                        {payoutSummary}
                    </Text>
                </Section>

                <Section style={btnContainer}>
                    <Button
                        style={button}
                        href={`${process.env.NEXT_PUBLIC_BASE_URL}/finance`}
                    >
                        ไปที่หน้าการเงินเพื่อทำจ่าย
                    </Button>
                </Section>

                <Text style={footer}>
                    นี่คือข้อความอัตโนมัติจากระบบ Cost Management
                </Text>
            </Container>
        </Body>
    </Html>
);

export default PayoutAlertEmail;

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
    color: "#333",
    fontSize: "24px",
    fontWeight: "bold",
    textAlign: "center" as const,
    margin: "30px 0",
};

const section = {
    padding: "0 48px",
};

const text = {
    color: "#333",
    fontSize: "16px",
    lineHeight: "24px",
    textAlign: "left" as const,
    padding: "0 48px",
};

const details = {
    color: "#444",
    fontSize: "15px",
    lineHeight: "22px",
    margin: "12px 0",
};

const summaryBox = {
    backgroundColor: "#f9f9f9",
    borderRadius: "8px",
    padding: "16px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "#555",
    border: "1px solid #eee",
    whiteSpace: "pre-line" as const,
};

const btnContainer = {
    textAlign: "center" as const,
    marginTop: "32px",
};

const button = {
    backgroundColor: "#e11d48",
    borderRadius: "5px",
    color: "#fff",
    fontSize: "16px",
    fontWeight: "bold",
    textDecoration: "none",
    textAlign: "center" as const,
    display: "inline-block",
    padding: "12px 24px",
};

const footer = {
    color: "#8898aa",
    fontSize: "12px",
    lineHeight: "16px",
    textAlign: "center" as const,
    marginTop: "48px",
};
