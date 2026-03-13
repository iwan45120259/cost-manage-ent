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

interface NewUserAdminEmailProps {
    userEmail?: string;
    userName?: string;
}

export const NewUserAdminEmail = ({
    userEmail = "—",
    userName = "ผู้ใช้งานใหม่",
}: NewUserAdminEmailProps) => (
    <Html>
        <Head />
        <Preview>{`มีผู้ใช้งานใหม่ลงทะเบียน: ${userName}`}</Preview>
        <Body style={main}>
            <Container style={container}>
                <Heading style={h1}>แจ้งเตือนผู้ใช้งานใหม่ 🆕</Heading>
                <Text style={text}>
                    มีผู้ใช้งานใหม่ลงทะเบียนในระบบ <strong>SOM KROB KID</strong> และกำลังรอการอนุมัติ:
                </Text>
                <Section style={section}>
                    <Text style={details}>
                        <strong>ชื่อ:</strong> {userName}
                    </Text>
                    <Text style={details}>
                        <strong>อีเมล:</strong> {userEmail}
                    </Text>
                </Section>
                <Section style={btnContainer}>
                    <Button
                        style={button}
                        href={`${process.env.NEXT_PUBLIC_BASE_URL}/users`}
                    >
                        ไปที่หน้าจัดการผู้ใช้งาน
                    </Button>
                </Section>
                <Text style={footer}>
                    นี่คือข้อความอัตโนมัติจากระบบ Cost Management
                </Text>
            </Container>
        </Body>
    </Html>
);

export default NewUserAdminEmail;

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

const section = {
    padding: "0 48px",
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
};

const details = {
    color: "#444",
    fontSize: "14px",
    lineHeight: "24px",
    margin: "4px 0",
};

const btnContainer = {
    textAlign: "center" as const,
    marginTop: "32px",
};

const button = {
    backgroundColor: "#4f46e5",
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
