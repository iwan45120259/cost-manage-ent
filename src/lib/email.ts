export async function triggerEmail(to: string, type: string, payload: any) {
    try {
        const response = await fetch('/api/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ to, type, payload }),
        });

        if (!response.ok) {
            const error = await response.json();
            console.error('Email trigger failed:', error);
        }
    } catch (error) {
        console.error('Email trigger error:', error);
    }
}
