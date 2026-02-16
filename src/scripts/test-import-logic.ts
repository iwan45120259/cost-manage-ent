
import { processRows, CSVRow } from '../lib/csvImport';

// Mock console.log to keep output clean or just use it directly
console.log("🚀 Starting Import Logic Tests...\n");

const testCases: { name: string; data: CSVRow[]; expectedValid: boolean; expectedErrors?: number }[] = [
    {
        name: "✅ Valid Data (Standard)",
        data: [
            {
                projectName: "Project A",
                ownerEmail: "owner@test.com",
                transactionDate: "2023-01-01",
                description: "Test Item",
                category: "quotation",
                amount: "1000",
                expenseType: "goods",
                status: "pending"
            }
        ],
        expectedValid: true
    },
    {
        name: "❌ Missing Required Fields (Project Name)",
        data: [
            {
                projectName: "",
                ownerEmail: "owner@test.com",
                transactionDate: "2023-01-01",
                description: "Test Item",
                category: "quotation",
                amount: "1000",
                expenseType: "goods"
            }
        ],
        expectedValid: false,
        expectedErrors: 1
    },
    {
        name: "❌ Invalid Email Format",
        data: [
            {
                projectName: "Project B",
                ownerEmail: "invalid-email",
                transactionDate: "2023-01-01",
                description: "Test Item",
                category: "quotation",
                amount: "1000",
                expenseType: "goods"
            }
        ],
        expectedValid: false,
        expectedErrors: 1
    },
    {
        name: "✅ Valid Date Format (DD/MM/YYYY)",
        data: [
            {
                projectName: "Project C",
                ownerEmail: "owner@test.com",
                transactionDate: "31/12/2023", // Correct format now
                description: "Test Item",
                category: "quotation",
                amount: "1000",
                expenseType: "goods",
                status: "pending"
            }
        ],
        expectedValid: true
    },
    {
        name: "❌ Negative Amount",
        data: [
            {
                projectName: "Project D",
                ownerEmail: "owner@test.com",
                transactionDate: "2023-01-01",
                description: "Test Item",
                category: "quotation",
                amount: "-500",
                expenseType: "goods"
            }
        ],
        expectedValid: false,
        expectedErrors: 1
    },
    {
        name: "❌ Services without Payee",
        data: [
            {
                projectName: "Project E",
                ownerEmail: "owner@test.com",
                transactionDate: "2023-01-01",
                description: "Service Fee",
                category: "tax_invoice",
                amount: "1000",
                expenseType: "services",
                // payeeName is missing
            }
        ],
        expectedValid: false,
        expectedErrors: 1
    },
    {
        name: "✅ Services with Payee",
        data: [
            {
                projectName: "Project E",
                ownerEmail: "owner@test.com",
                transactionDate: "2023-01-01",
                description: "Service Fee",
                category: "tax_invoice",
                amount: "1000",
                expenseType: "services",
                payeeName: "Vendor X",
                payeePercentage: "3"
            }
        ],
        expectedValid: true
    }
];

let passed = 0;
let failed = 0;

testCases.forEach((test, index) => {
    console.log(`Test ${index + 1}: ${test.name}`);
    const result = processRows(test.data);

    const isValid = result.success;
    const errorCount = result.errors.length;

    let isSuccess = false;
    if (test.expectedValid) {
        isSuccess = isValid;
    } else {
        isSuccess = !isValid && (test.expectedErrors ? errorCount === test.expectedErrors : errorCount > 0);
    }

    if (isSuccess) {
        console.log(`  PASSED ✅`);
        passed++;
    } else {
        console.log(`  FAILED ❌`);
        console.log(`  Expected Valid: ${test.expectedValid}, Got: ${isValid}`);
        console.log(`  Errors Found: ${errorCount}`);
        if (result.errors.length > 0) {
            result.errors.forEach(e => console.log(`    - ${e.field}: ${e.message}`));
        }
        failed++;
    }
    console.log('--------------------------------------------------');
});

console.log(`\nResults: ${passed} Passed, ${failed} Failed`);

if (failed > 0) {
    process.exit(1);
} else {
    process.exit(0);
}
