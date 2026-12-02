/** @jsx jsx */
import { React, jsx } from 'jimu-core'
import { type AllWidgetSettingProps } from 'jimu-for-builder'
import { SettingSection, SettingRow } from 'jimu-ui/advanced/setting-components'
import { TextInput, TextArea } from 'jimu-ui'
import { type IMConfig } from '../config'
import { FIELDS, SECTIONS } from './fields'
import defaultMessages from './translations/default'

const Setting = (props: AllWidgetSettingProps<IMConfig>) => {
  const update = (key: string, value: string) => {
    props.onSettingChange({
      id: props.id,
      config: props.config.set(key, value.trim())
    })
  }

  return (
    <div className="widget-setting-sig-portail">
      {SECTIONS.map(section => (
        <SettingSection key={section.title} title={section.title}>
          <div style={{ fontSize: 12, opacity: 0.75, marginBottom: 8, lineHeight: 1.4 }}>{section.intro}</div>
          {FIELDS.filter(f => f.section === section.title).map(f => {
            const value = ((props.config as any)?.[f.key] ?? '') as string
            const manque = f.required && !value
            return (
              <SettingRow key={f.key} flow="wrap" label={f.label}>
                {f.multiline
                  ? <TextArea
                      className="w-100"
                      size="sm"
                      placeholder={f.placeholder}
                      defaultValue={value}
                      onBlur={(e: any) => update(f.key, e.target.value)}
                    />
                  : <TextInput
                      className="w-100"
                      size="sm"
                      placeholder={f.placeholder}
                      defaultValue={value}
                      onAcceptValue={(v: string) => update(f.key, v)}
                    />}
                {f.hint && <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2, lineHeight: 1.35 }}>{f.hint}</div>}
                {manque && <div style={{ fontSize: 11, color: '#d93025', marginTop: 2 }}>{defaultMessages.missing}</div>}
              </SettingRow>
            )
          })}
        </SettingSection>
      ))}
    </div>
  )
}

export default Setting
