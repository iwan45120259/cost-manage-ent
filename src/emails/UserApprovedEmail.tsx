import {
    Body,
    Container,
    Head,
    Heading,
    Html,
    Preview,
    Section,
    Text,
    Link,
    Button,
} from "@react-email/components";
import * as React from "react";

interface UserApprovedEmailProps {
    userName?: string;
}

export const UserApprovedEmail = ({
    userName = "User",
}: UserApprovedEmailProps) => (
    <Html>
        <Head />
        <Preview>บัญชีของคุณได้รับการอนุมัติแล้ว! 🎉</Preview>
        <Body style={main}>
            <Container style={container}>
                <Heading style={h1}>ยินดีด้วย! บัญชีของคุณได้รับการอนุมัติแล้ว 🔓</Heading>
                <Text style={text}>
                    สวัสดีครับคุณ <strong>{userName}</strong> บัญชีของคุณในระบบ <strong>SOM KROB KID Cost Management</strong> ได้รับการอนุมัติสิทธิ์การเข้าใช้งานเรียบร้อยแล้วครับ
                </Text>
                <Section style={btnContainer}>
                    <Button
                        style={button}
                        href={`${process.env.NEXT_PUBLIC_BASE_URL}`}
                    >
                        เข้าสู่ระบบเพื่อเริ่มใช้งาน
                    </Button>
                </Section>
                <Text style={footer}>
                    ขอให้มีความสุขกับการทำงานครับ<br />
                    ระบบ Cost Management
                </Text>
            </Container>
        </Body>
    </Html>
);

export default UserApprovedEmail;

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

const text = {
    color: "#333",
    fontSize: "16px",
    lineHeight: "26px",
    textAlign: "center" as const,
    padding: "0 48px",
};

const btnContainer = {
    textAlign: "center" as const,
    marginTop: "32px",
};

const button = {
    backgroundColor: "#10b981", // Green for approval
    borderRadius: "8px",
    color: "#fff",
    fontSize: "16px",
    fontWeight: "bold",
    textDecoration: "none",
    textAlign: "center" as const,
    display: "block",
    padding: "12px 24px",
};

const footer = {
    color: "#8898aa",
    fontSize: "12px",
    lineHeight: "16px",
    textAlign: "center" as const,
    marginTop: "48px",
};
