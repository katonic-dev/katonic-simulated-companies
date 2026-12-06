"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_pack_pages_agree.py",
    "tests/test_runbook_documents.py",
    "tests/test_site_manual_documents.py",
    "tests/test_systems_pages.py",
    "tests/test_work_room_form_message.py",
    "tests/test_workflow_canvases.py",
    "tests/test_workflow_canvases_every_pack.py",
    "tests/test_workflow_inventory_reconciliation.py",
    "tests/test_workflow_steps_billing_and_revenue.py",
    "tests/test_workflow_steps_churn_prediction.py",
    "tests/test_workflow_steps_complaint_handling.py",
    "tests/test_workflow_steps_data_subject_request.py",
    "tests/test_workflow_steps_fraud_detection.py",
    "tests/test_workflow_steps_network_optimization.py",
    "tests/test_workflow_steps_network_security.py",
    "tests/test_workflow_steps_order_fallout.py",
    "tests/test_workflow_steps_planned_work_notification.py",
    "tests/test_workflow_steps_predictive_maintenance.py",
    "tests/test_workflow_steps_regulatory_monitoring.py",
    "tests/test_workflow_steps_regulatory_return_preparation.py",
    "tests/test_workflow_steps_tender_response.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_holds_a_change_but_the_requests_that_wait",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_billing.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file",
        "test_the_eight_adjustment_rules_in_order",
        "test_the_system_has_its_eighteen_operations_by_the_names_of_the_area_file"
    ],
    "tests/test_business.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file"
    ],
    "tests/test_care.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file",
        "test_the_system_has_its_ten_operations_by_the_names_of_the_area_file"
    ],
    "tests/test_catalogue.py": [
        "test_every_case_of_the_design_is_in_the_scenarios_file",
        "test_the_six_approved_offers_carry_their_conditions_as_text_and_as_facts",
        "test_the_twelve_clauses_in_order_with_the_texts_of_the_design"
    ],
    "tests/test_catalogue_documents.py": [
        "test_a_pdf_stands_beside_each_markdown_file",
        "test_every_clause_plan_add_on_and_zone_is_in_a_document_word_for_word",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_are_three_documents_and_no_other_file",
        "test_what_is_kept_on_purpose_is_in_the_documents_as_the_data_has_it"
    ],
    "tests/test_customer_contacts.py": [
        "test_every_case_of_the_design_file_is_in_the_scenarios_file"
    ],
    "tests/test_fraud_documents.py": [
        "test_a_pdf_stands_beside_each_markdown_file",
        "test_every_rule_of_the_fraud_system_is_in_a_document_word_for_word",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_are_three_documents_and_no_other_file"
    ],
    "tests/test_fraud_swaps.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file"
    ],
    "tests/test_inventory_network.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file",
        "test_the_order_ids_the_rows_name_are_those_of_the_design_s_table"
    ],
    "tests/test_orders.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_file",
        "test_the_system_has_twelve_operations_with_the_right_kinds"
    ],
    "tests/test_policy_documents.py": [
        "test_a_pdf_stands_beside_each_markdown_file",
        "test_every_section_the_system_serves_is_in_the_file_with_its_number",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_is_one_document_for_every_policy_and_no_other_file"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_of_the_area_file_is_on_the_page"
    ],
    "tests/test_wholesale_documents.py": [
        "test_a_pdf_stands_beside_each_markdown_file",
        "test_every_clause_point_and_paragraph_is_in_a_document_word_for_word",
        "test_the_folder_has_a_readme_that_is_what_the_script_writes",
        "test_the_markdown_file_is_what_the_data_gives",
        "test_there_are_eight_documents_and_no_other_file",
        "test_what_is_kept_on_purpose_is_in_the_documents_as_the_data_has_it"
    ],
    "tests/test_workflow_number_porting_check.py": [
        "test_npc_a_message_without_one_request_id_stops_first",
        "test_npc_a_missing_authorisation_quotes_the_request_and_its_free_text",
        "test_npc_a_range_names_the_number_that_is_not_on_the_losing_account",
        "test_npc_a_right_answer_passes_the_checks_of_its_test",
        "test_npc_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_npc_an_authorisation_judged_where_the_request_carries_none_is_refused",
        "test_npc_another_request_than_the_one_asked_for_stops",
        "test_npc_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_npc_rules_the_code_cannot_write_stop_before_the_model",
        "test_npc_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_npc_the_note_is_shown_beside_the_names_and_never_marked_met",
        "test_npc_well_formed_wrong_answers_are_not_seen_by_the_code"
    ],
    "tests/test_workflow_steps.py": [
        "test_a_code_step_takes_a_tool_steps_output_whole",
        "test_a_step_file_uses_the_standard_library_only",
        "test_every_code_step_holds_the_functions_of_the_step_file_unchanged",
        "test_the_readme_lists_the_tests_it_answers_and_the_ones_it_leaves_out",
        "test_the_readme_names_every_code_step_and_keeps_no_record_of_our_own_runs",
        "test_tte_a_message_without_one_ticket_id_stops_first",
        "test_tte_a_right_answer_passes_the_checks_of_its_test",
        "test_tte_a_ticket_with_no_alarm_quotes_the_note_that_no_test_was_run",
        "test_tte_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_tte_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_tte_after_an_approval_the_note_is_the_summary_the_reply_shows_word_for_word",
        "test_tte_another_ticket_than_the_one_asked_for_stops",
        "test_tte_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_tte_the_code_steps_as_pasted_give_what_step_py_gives"
    ],
    "tests/test_workflow_steps_bill_dispute_investigation.py": [
        "test_bdi_a_charge_of_a_shape_the_code_is_not_written_for_stops",
        "test_bdi_a_message_without_one_dispute_id_stops_first",
        "test_bdi_a_pass_bought_after_the_usage_does_not_cover_it_and_goodwill_is_left_open",
        "test_bdi_a_read_with_no_marker_stops_and_the_save_refuses_a_draft_that_drops_or_adds_it",
        "test_bdi_a_right_answer_passes_the_checks_of_its_test",
        "test_bdi_a_third_partys_charge_is_not_stretched_to_a_rule",
        "test_bdi_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_bdi_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_bdi_another_dispute_than_the_one_asked_for_stops",
        "test_bdi_exactly_on_the_limit_is_within_and_does_not_go_to_the_supervisor",
        "test_bdi_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_bdi_rules_the_code_was_not_written_for_stop_before_the_model",
        "test_bdi_the_age_is_the_systems_and_the_earlier_contact_is_worth_a_look",
        "test_bdi_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_bdi_the_marker_is_not_sent_to_the_model_and_no_answer_moves_it",
        "test_bdi_the_marker_stands_first_and_changes_no_amount_figure_or_finding"
    ],
    "tests/test_workflow_steps_change_request_review.py": [
        "test_crr_a_core_site_approval_is_read_from_the_request",
        "test_crr_a_message_without_one_request_id_stops_first",
        "test_crr_a_notice_judged_where_no_rule_asks_is_refused",
        "test_crr_a_partners_request_names_its_documents_and_every_row_is_silent",
        "test_crr_a_right_answer_passes_the_checks_of_its_test",
        "test_crr_a_rollback_plan_that_is_no_plan_is_quoted_whole",
        "test_crr_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_crr_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_crr_another_request_than_the_one_asked_for_stops",
        "test_crr_code_finds_the_id_the_chat_agent_misread",
        "test_crr_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_crr_rules_the_code_cannot_write_stop_before_the_model",
        "test_crr_steps_that_only_check_and_work_at_the_ends_of_a_link_are_no_disagreement",
        "test_crr_the_code_steps_as_pasted_give_what_step_py_gives"
    ],
    "tests/test_workflow_steps_contact_summary.py": [
        "test_cs_a_contact_with_nothing_agreed_has_three_rows",
        "test_cs_a_matter_copied_with_its_end_punctuation_gives_the_same_note",
        "test_cs_a_matter_is_the_customers_words_and_may_hold_a_figure_they_said",
        "test_cs_a_message_without_one_transcript_id_stops_first",
        "test_cs_a_right_answer_passes_the_checks_of_its_test",
        "test_cs_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_cs_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_cs_another_transcript_than_the_one_asked_for_stops",
        "test_cs_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_cs_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cs_the_line_a_customer_names_is_set_beside_the_case_by_code",
        "test_cs_the_model_is_given_the_turns_and_nothing_of_the_case",
        "test_cs_the_promise_is_recorded_as_said_and_the_amount_that_cannot_be_read_is_written_nowhere",
        "test_cs_two_matters_each_have_their_turns_and_one_with_nothing_agreed_says_so"
    ],
    "tests/test_workflow_steps_enterprise_quote_preparation.py": [
        "test_eqp_a_message_without_one_requirement_id_stops_first",
        "test_eqp_a_right_answer_passes_the_checks_of_its_test",
        "test_eqp_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_eqp_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_eqp_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_eqp_one_line_said_to_differ_twice_is_refused",
        "test_eqp_reads_that_are_not_the_ones_asked_for_stop_before_the_model",
        "test_eqp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_eqp_the_rows_come_from_the_system_and_the_customer_s_words"
    ],
    "tests/test_workflow_steps_post_incident_review.py": [
        "test_pir_a_message_without_one_incident_id_stops_first",
        "test_pir_a_recorded_cause_quoted_under_its_ticket_is_left_out_and_is_no_fault",
        "test_pir_a_right_answer_passes_the_checks_of_its_test",
        "test_pir_a_step_with_no_time_and_a_cause_no_record_states_are_rows_with_no_time",
        "test_pir_a_ticket_id_with_other_words_is_still_refused",
        "test_pir_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_pir_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_pir_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_pir_reads_that_do_not_belong_together_stop_before_the_model",
        "test_pir_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pir_the_gaps_section_gives_every_wait_with_the_systems_sentence",
        "test_pir_the_restore_row_names_both_records_and_the_entries_behind_them",
        "test_pir_the_review_has_the_seven_sections_of_the_format_in_order"
    ],
    "tests/test_workflow_steps_scam_report_triage.py": [
        "test_srt_a_bad_read_stops_before_the_save",
        "test_srt_a_message_that_asks_to_block_stops_before_any_read",
        "test_srt_a_message_with_no_period_or_no_date_stops_first",
        "test_srt_a_period_with_no_report_stops_with_the_systems_sentence",
        "test_srt_a_right_answer_passes_the_checks_of_its_test",
        "test_srt_a_second_run_saves_the_next_version_and_says_so",
        "test_srt_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_srt_a_wrong_answer_stops_the_run_before_the_save",
        "test_srt_an_answer_that_is_not_json_or_has_no_list_stops",
        "test_srt_another_period_than_the_one_asked_for_stops",
        "test_srt_no_reply_when_the_save_was_not_applied_or_is_not_the_body",
        "test_srt_the_code_steps_give_what_step_py_gives",
        "test_srt_the_last_day_is_found_in_the_message",
        "test_srt_the_model_is_asked_once_for_each_wording",
        "test_srt_the_period_to_28_nov_has_ten_rows_and_two_requests"
    ],
    "tests/test_workflow_steps_service_level_report.py": [
        "test_slr_a_message_without_one_contract_stops_first",
        "test_slr_a_message_without_one_month_stops_first",
        "test_slr_a_month_that_is_not_over_stops_before_the_model",
        "test_slr_a_right_answer_passes_the_checks_of_its_test",
        "test_slr_a_second_measure_of_other_outages_stops_before_the_save",
        "test_slr_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_slr_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_slr_both_availability_figures_stand_where_an_outage_is_excluded",
        "test_slr_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_slr_planned_work_is_settled_by_the_dates_without_the_model",
        "test_slr_reads_that_are_not_the_ones_asked_for_stop_before_the_model",
        "test_slr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_slr_the_last_complete_month_is_what_a_schedule_sends",
        "test_slr_the_send_after_an_approval_records_the_version_this_run_saved"
    ],
    "tests/test_workflow_steps_settlement_reconciliation.py": [
        "test_sr_a_message_without_one_statement_id_stops_first",
        "test_sr_a_right_answer_passes_the_checks_of_its_test",
        "test_sr_a_rounding_is_put_down_only_to_a_note_that_says_so",
        "test_sr_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_sr_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_sr_an_answer_in_a_code_fence_is_read",
        "test_sr_another_statement_or_another_measure_stops_before_the_model",
        "test_sr_every_mark_and_cause_is_the_one_the_scenarios_give",
        "test_sr_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_sr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_sr_the_proposal_is_the_first_of_five_that_fits_and_names_the_rows_of_the_measure",
        "test_sr_the_rows_of_stm_5401_quote_the_system_in_full",
        "test_sr_the_system_refuses_a_body_the_code_would_not_write"
    ],
    "tests/test_workflow_steps_sim_swap_check.py": [
        "test_ssc_a_change_exactly_on_the_limit_stands_as_the_look_up_says",
        "test_ssc_a_document_that_shows_other_details_is_a_further_finding",
        "test_ssc_a_look_up_for_another_request_or_other_hours_stops",
        "test_ssc_a_look_up_with_no_answer_is_marked_missing_and_goes_to_the_fraud_desk",
        "test_ssc_a_message_without_one_request_id_stops_first",
        "test_ssc_a_power_of_attorney_is_quoted_and_the_procedure_is_silent",
        "test_ssc_a_procedure_the_code_cannot_write_stops_before_the_model",
        "test_ssc_a_reason_that_says_lost_is_a_lost_sim_whatever_the_model_answers",
        "test_ssc_a_reason_with_no_word_of_loss_stays_another_reason",
        "test_ssc_a_right_answer_passes_the_checks_of_its_tests",
        "test_ssc_a_value_copied_with_its_full_stop_is_the_same_value",
        "test_ssc_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_ssc_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_ssc_another_request_than_the_one_asked_for_stops",
        "test_ssc_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_ssc_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ssc_the_look_up_is_asked_with_the_hours_of_id_5",
        "test_ssc_the_look_up_leaves_no_record_behind",
        "test_ssc_the_row_gives_the_whole_sentence_whichever_part_was_quoted",
        "test_ssc_two_changes_inside_the_days_give_two_rows_with_their_contacts"
    ],
    "tests/test_workflow_steps_wholesale_agreement_review.py": [
        "test_war_a_message_without_one_agreement_id_stops_first",
        "test_war_a_right_answer_passes_the_checks_of_its_test",
        "test_war_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_war_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_war_every_row_rests_on_the_parts_and_mark_the_scenarios_give",
        "test_war_no_reply_is_written_when_the_saved_draft_is_not_the_one_checked",
        "test_war_reads_that_are_not_what_was_asked_for_stop_before_the_model",
        "test_war_the_cells_are_the_records_own_words_and_figures",
        "test_war_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_war_the_proposal_is_the_first_of_five_that_fits_and_the_system_calls_for_the_same",
        "test_war_the_question_gives_the_standard_clause_of_each_point_and_flags_the_schedule_not_on_file"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
