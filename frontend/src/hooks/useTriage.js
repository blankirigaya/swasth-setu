import { useState, useCallback } from 'react'
import { openai, getTriageSystemPrompt } from '../lib/openai'
import { getHFTriage, getWHOTriage } from '../lib/triageHF'

function buildRuleBasedResult(symptomText) {
  const who = getWHOTriage(symptomText)
  return {
    symptoms: symptomText
      .split(/[,\n]/)
      .map((symptom) => symptom.trim())
      .filter(Boolean),
    severity: who.label,
    sickle_cell_risk: false,
    brief: `Rule-based triage marked this case as ${who.label}.`,
  }
}

export function useTriage() {
  const [result, setResult] = useState(null)
  const [hfResult, setHfResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const runTriage = useCallback(async (symptomText, district) => {
    if (!symptomText || !district) {
      setError('Symptom text and district are required.')
      return null
    }

    // Reject gibberish: must have at least 3 real words (4+ chars each)
    const words = symptomText.trim().split(/\s+/)
    const realWords = words.filter(w => /^[a-zA-Z]{3,}$/.test(w))
    if (symptomText.trim().length < 10 || realWords.length < 2) {
      setError('Please describe the symptoms clearly (e.g. "fever for 3 days, joint pain").')
      return null
    }

    // Reject if too many consecutive consonants — likely keyboard mashing
    if (/[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]{5,}/.test(symptomText)) {
      setError('Symptoms description does not look valid. Please type real symptoms.')
      return null
    }

    setLoading(true)
    setError(null)
    setResult(null)
    setHfResult(null)

    try {
      console.log("Analysis starting")
      const aiClient = openai()
      console.log("AI client:", aiClient)
      console.log("OpenAI object:", openai)
      const canUseOpenAI = Boolean(aiClient?.chat?.completions?.create)
      if (aiClient && !canUseOpenAI) {
        console.error('OpenAI chat completions API is unavailable.', aiClient)
      }

      // Fire OpenAI (primary, when configured) and HF (secondary suggestion) in parallel.
      const [openAISettled, hfSettled] = await Promise.allSettled([
        canUseOpenAI
          ? aiClient.chat.completions.create({
              model: 'gpt-4o',
              messages: [
                { role: 'system', content: getTriageSystemPrompt(district) },
                { role: 'user', content: `Patient symptoms: ${symptomText}` },
              ],
              temperature: 0.2,
              max_tokens: 300,
            })
          : Promise.resolve(null),
        getHFTriage(symptomText),
      ])

      // HF wins if it responded; otherwise fall back to WHO keyword rules.
      const hfRaw = hfSettled.status === 'fulfilled' ? hfSettled.value : null
      setHfResult(hfRaw || getWHOTriage(symptomText))

      if (!canUseOpenAI) {
        const fallback = buildRuleBasedResult(symptomText)
        setResult(fallback)
        return fallback
      }

      if (openAISettled.status !== 'fulfilled') {
        throw new Error(openAISettled.reason?.message || 'Failed to analyze symptoms. Please try again.')
      }

      const raw = openAISettled.value.choices[0]?.message?.content?.trim()
      if (!raw) throw new Error('Empty response from AI model.')
      const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
      const parsed = JSON.parse(cleaned)
      if (
        !parsed.severity ||
        !Array.isArray(parsed.symptoms) ||
        typeof parsed.sickle_cell_risk !== 'boolean' ||
        !parsed.brief
      ) {
        throw new Error('Unexpected response format from AI model.')
      }
      setResult(parsed)
      return parsed
    } catch (err) {
      setError(err?.message || 'Failed to analyze symptoms. Please try again.')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  return { result, hfResult, loading, error, runTriage }
}
