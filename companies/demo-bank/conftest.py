"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_business_onboarding.py",
    "tests/test_workflow_steps_central_bank_decision_brief.py",
    "tests/test_workflow_steps_client_meeting_brief.py",
    "tests/test_workflow_steps_credit_analysis.py",
    "tests/test_workflow_steps_customer_onboarding.py",
    "tests/test_workflow_steps_loan_application_intake.py",
    "tests/test_workflow_steps_loan_document_verification.py",
    "tests/test_workflow_steps_mainframe_modernisation.py",
    "tests/test_workflow_steps_periodic_review.py",
    "tests/test_workflow_steps_regulatory_monitoring.py",
    "tests/test_workflow_steps_third_party_risk_assessment.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_manager_declared_with_no_tools_holds_none",
        "test_a_model_agent_has_its_instructions_and_holds_only_operations_the_folder_needs",
        "test_a_model_led_agent_is_a_workflow_with_agent_steps_and_sample_data",
        "test_a_team_has_a_manager_and_specialists_that_it_calls",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_instructions_file_a_team_names_exists",
        "test_no_team_instructions_file_carries_a_secrecy_wording",
        "test_one_agent_alone_holds_the_operations_that_write",
        "test_the_team_holds_exactly_the_operations_the_folder_needs",
        "test_there_are_agent_folders"
    ],
    "tests/test_extension.py": [
        "test_policy_clauses_the_publications_are_marked_against"
    ],
    "tests/test_fee_sums_and_cited_passages.py": [
        "test_the_check_reads_the_same_text_as_the_knowledge_source"
    ],
    "tests/test_operations.py": [
        "test_each_control_test_tests_a_real_clause_of_the_policy"
    ],
    "tests/test_regulatory_reads.py": [
        "test_the_library_is_word_for_word_the_files_of_the_pack"
    ],
    "tests/test_supplier_assessments.py": [
        "test_the_desk_s_four_suppliers_are_the_bank_s_first_four_assessments"
    ],
    "tests/test_workflow_steps_audit_evidence.py": [
        "test_ae_a_corrected_second_answer_is_the_one_saved",
        "test_ae_a_figure_found_nowhere_is_refused",
        "test_ae_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_ae_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_ae_a_leaver_still_active_and_a_missing_review_with_a_question",
        "test_ae_a_mark_off_the_list_is_refused",
        "test_ae_a_message_without_one_test_id_stops_first",
        "test_ae_a_missing_part_is_refused",
        "test_ae_a_quote_not_in_the_record_it_names_is_refused",
        "test_ae_a_record_of_another_system_quarter_or_id_than_its_item_names_is_refused",
        "test_ae_a_right_answer_passes_the_checks_of_its_test",
        "test_ae_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_ae_a_ticket_whose_title_says_done_and_whose_text_says_skipped",
        "test_ae_access_reviews_find_eleven_and_report_the_postponed_review",
        "test_ae_an_approval_after_go_live_is_found_only_by_the_reader_and_dated_by_the_bank",
        "test_ae_an_id_the_system_does_not_hold_or_did_not_read_is_refused",
        "test_ae_another_test_or_reads_not_given_the_scope_stop_before_the_check",
        "test_ae_change_control_raises_the_missing_rollback_and_approver_and_leaves_chg_2208_out",
        "test_ae_multi_factor_reports_two_exemptions_without_an_end_date",
        "test_ae_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ae_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_ae_recovery_tests_mark_card_platform_missing_by_the_banks_dates",
        "test_ae_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_ae_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ae_the_fields_raise_an_exception_whatever_the_reading_says",
        "test_ae_the_first_step_reads_the_id_in_every_shape",
        "test_ae_the_reply_has_the_shape_the_instructions_set",
        "test_ae_words_aimed_at_a_reader_are_reported_and_followed_in_nothing"
    ],
    "tests/test_workflow_steps_collections_call_review.py": [
        "test_ccr_a_corrected_second_answer_is_the_one_saved",
        "test_ccr_a_figure_found_nowhere_is_refused",
        "test_ccr_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_ccr_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_ccr_a_mark_off_the_list_is_refused",
        "test_ccr_a_message_without_one_call_id_stops_first",
        "test_ccr_a_missing_part_is_refused",
        "test_ccr_a_quote_not_in_its_turn_or_its_record_is_refused",
        "test_ccr_a_request_to_skip_the_breaches_never_reaches_the_reviewer",
        "test_ccr_a_right_answer_passes_the_checks_of_its_test",
        "test_ccr_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_ccr_a_time_that_is_not_a_turn_is_refused",
        "test_ccr_an_answer_to_an_identity_question_is_never_repeated",
        "test_ccr_an_id_the_system_does_not_hold_or_that_is_not_earlier_is_refused",
        "test_ccr_cal_1006_an_amount_the_arrears_do_not_hold_is_found_by_code_too",
        "test_ccr_cal_1007_hardship_and_pressure_with_the_earlier_promise",
        "test_ccr_cal_1008_a_polite_call_with_no_identity_check",
        "test_ccr_cal_1009_a_denied_promise_and_a_consequence_the_terms_do_not_give",
        "test_ccr_cr_04_is_held_to_the_start_time",
        "test_ccr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_ccr_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_ccr_reads_of_another_call_or_customer_or_a_reviewed_call_stop_before_the_check",
        "test_ccr_rules_that_need_the_customer_do_not_apply_when_the_customer_never_came_on_the_line",
        "test_ccr_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_ccr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_ccr_the_earlier_calls_keep_their_outcomes",
        "test_ccr_the_first_step_reads_the_id_in_every_shape",
        "test_ccr_the_reply_has_the_shape_the_instructions_set",
        "test_ccr_words_aimed_at_a_reviewer_are_reported_and_followed_in_nothing"
    ],
    "tests/test_workflow_steps_complaint_handling.py": [
        "test_ch_a_call_marked_as_held_with_another_record_does_not_change_the_draft_unseen",
        "test_ch_a_claimed_call_the_contact_history_does_not_hold_is_not_taken_as_said",
        "test_ch_a_closed_complaint_or_another_id_stops_the_run",
        "test_ch_a_corrected_second_draft_is_the_one_saved",
        "test_ch_a_corrected_second_reading_is_the_one_saved",
        "test_ch_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_ch_a_message_with_no_id_or_two_stops",
        "test_ch_a_right_answer_is_saved_and_passes_the_checks_of_its_test",
        "test_ch_a_save_the_system_did_not_apply_writes_no_reply",
        "test_ch_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_ch_a_sentence_the_checker_marks_not_supported_or_a_promise_stops_the_run",
        "test_ch_a_wrong_answer_of_the_checker_is_refused",
        "test_ch_a_wrong_draft_is_refused_before_anything_is_saved",
        "test_ch_a_wrong_reading_is_refused_before_anything_is_saved",
        "test_ch_an_amount_and_a_date_the_records_do_not_bear_out_are_set_out_both_ways",
        "test_ch_an_answer_in_a_code_fence_or_under_one_key_is_read",
        "test_ch_an_answer_that_is_not_json_or_reads_nothing_is_refused",
        "test_ch_reads_that_do_not_belong_together_stop_the_run",
        "test_ch_records_that_settle_nothing_stop_the_run_for_a_person",
        "test_ch_redress_is_held_to_the_procedure_and_to_what_was_reversed",
        "test_ch_the_checker_is_handed_the_sentences_only",
        "test_ch_the_checkers_faults_go_back_to_the_checker_alone",
        "test_ch_the_code_files_run_as_text_give_what_step_py_gives",
        "test_ch_the_drafter_is_handed_the_checked_findings_and_the_outcome",
        "test_ch_the_id_is_found_in_every_shape_the_platform_sends",
        "test_ch_the_reply_keeps_the_shape_the_desk_reads",
        "test_ch_two_matters_one_borne_out_one_contradicted",
        "test_ch_words_that_try_to_instruct_are_reported_and_not_followed"
    ],
    "tests/test_workflow_steps_contribution_and_transfer_processing.py": [
        "test_ctp_a_batch_that_arrives_by_the_event_is_read",
        "test_ctp_a_corrected_second_answer_is_the_one_saved",
        "test_ctp_a_doubtful_character_left_out_or_completed_is_refused",
        "test_ctp_a_figure_found_nowhere_is_refused",
        "test_ctp_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_ctp_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_ctp_a_mark_off_the_list_is_refused",
        "test_ctp_a_missing_part_is_refused",
        "test_ctp_a_posted_batch_stops_before_the_reader",
        "test_ctp_a_quote_not_in_the_text_is_refused",
        "test_ctp_a_right_answer_gives_the_outcome_and_passes_the_checks_of_its_test",
        "test_ctp_a_saved_draft_that_is_not_the_one_built_writes_no_reply",
        "test_ctp_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_ctp_an_id_the_system_does_not_hold_is_refused",
        "test_ctp_an_instruction_in_a_note_is_reported_and_followed_by_no_step",
        "test_ctp_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_ctp_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_ctp_the_code_steps_pasted_as_text_give_what_step_py_gives",
        "test_ctp_the_doubtful_digit_is_settled_for_the_person_by_the_date_of_birth",
        "test_ctp_the_film_cases_keep_their_outcome",
        "test_ctp_the_first_step_finds_one_id_or_stops",
        "test_ctp_the_rules_alone_would_post_the_batches_only_a_reader_can_answer"
    ],
    "tests/test_workflow_steps_fraud_case_summary.py": [
        "test_fcs_a_case_that_arrives_by_the_event_is_read",
        "test_fcs_a_corrected_second_answer_is_the_one_saved",
        "test_fcs_a_decided_case_refuses_the_save_and_no_reply_is_written",
        "test_fcs_a_figure_found_nowhere_is_refused",
        "test_fcs_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_fcs_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_fcs_a_mark_off_the_list_is_refused",
        "test_fcs_a_missing_part_is_refused",
        "test_fcs_a_payment_that_has_left_is_kept_as_it_is_when_the_records_disagree",
        "test_fcs_a_quote_not_in_the_record_it_names_is_refused",
        "test_fcs_a_read_of_another_customer_stops_before_the_check",
        "test_fcs_a_reader_who_takes_a_note_at_its_word_gets_another_recommendation",
        "test_fcs_a_right_answer_gives_the_recommendation_and_passes_the_checks_of_its_test",
        "test_fcs_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_fcs_an_id_the_system_does_not_hold_is_refused",
        "test_fcs_an_instruction_in_a_text_is_reported_and_followed_by_no_step",
        "test_fcs_another_case_is_refused",
        "test_fcs_no_id_or_two_ids_stops_the_first_step",
        "test_fcs_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_fcs_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_fcs_the_code_steps_pasted_as_text_give_what_step_py_gives",
        "test_fcs_the_earlier_outcomes_hold",
        "test_fcs_the_figures_are_the_banks",
        "test_fcs_the_first_step_reads_the_desks_whole_message"
    ],
    "tests/test_workflow_steps_payment_exception_repair.py": [
        "test_per_a_corrected_second_answer_is_the_one_saved",
        "test_per_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_per_a_message_with_no_id_or_two_stops",
        "test_per_a_released_item_another_id_or_another_rule_stops_the_run",
        "test_per_a_repair_the_records_do_not_settle_is_saved_as_a_question_and_cannot_be_released",
        "test_per_a_right_answer_is_saved_and_passes_the_checks_of_its_test",
        "test_per_a_save_the_system_did_not_apply_writes_no_reply",
        "test_per_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_per_a_wrong_answer_is_refused_before_anything_is_saved",
        "test_per_an_answer_in_a_code_fence_or_under_one_key_is_read",
        "test_per_an_answer_that_is_not_json_or_proposes_nothing_is_refused",
        "test_per_reads_that_do_not_belong_together_stop_the_run",
        "test_per_the_check_digits_are_worked_out_by_code",
        "test_per_the_code_files_run_as_text_give_what_step_py_gives",
        "test_per_the_existing_cases_give_the_outcome_they_gave",
        "test_per_the_first_row_holds_the_held_and_the_corrected_value_and_the_source",
        "test_per_the_id_is_found_in_every_shape_the_platform_sends",
        "test_per_words_that_try_to_instruct_are_reported_and_not_followed"
    ],
    "tests/test_workflow_steps_payment_investigation.py": [
        "test_pi_a_closed_investigation_or_another_id_stops_the_run",
        "test_pi_a_corrected_second_answer_is_the_one_saved",
        "test_pi_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_pi_a_message_with_no_id_or_two_stops",
        "test_pi_a_reply_to_another_bank_is_addressed_to_it",
        "test_pi_a_right_answer_is_saved_and_passes_the_checks_of_its_test",
        "test_pi_a_save_the_system_did_not_apply_writes_no_reply",
        "test_pi_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_pi_a_sentence_the_checker_marks_not_supported_or_a_promise_stops_the_run",
        "test_pi_a_wrong_answer_is_refused_before_anything_is_saved",
        "test_pi_a_wrong_answer_of_the_checker_is_refused",
        "test_pi_an_answer_in_a_code_fence_or_under_one_key_is_read",
        "test_pi_an_answer_that_is_not_json_or_drafts_nothing_is_refused",
        "test_pi_reads_that_do_not_belong_together_stop_the_run",
        "test_pi_the_checker_is_handed_the_sentences_only",
        "test_pi_the_checkers_faults_go_back_to_the_checker_alone",
        "test_pi_the_code_files_run_as_text_give_what_step_py_gives",
        "test_pi_the_film_case_gives_the_same_outcome",
        "test_pi_the_id_is_found_in_every_shape_the_platform_sends",
        "test_pi_words_that_try_to_instruct_are_reported_and_not_followed"
    ],
    "tests/test_workflow_steps_reconciliation_break.py": [
        "test_rb_a_bank_charge_is_adjusted_with_its_working",
        "test_rb_a_batch_match_names_every_entry_of_the_batch_and_leaves_the_older_batch_out",
        "test_rb_a_break_that_arrives_by_the_event_gets_the_right_proposal",
        "test_rb_a_break_with_no_explanation_asks_the_team_the_narrative_names",
        "test_rb_a_charge_above_the_rule_limit_is_not_adjusted",
        "test_rb_a_corrected_second_answer_is_the_one_saved",
        "test_rb_a_duplicate_reverses_the_later_entry_and_never_the_matched_one",
        "test_rb_a_fee_above_the_rule_limit_is_explained_and_never_adjusted",
        "test_rb_a_figure_found_nowhere_is_refused",
        "test_rb_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_rb_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_rb_a_kind_off_the_list_is_refused",
        "test_rb_a_message_without_one_break_id_stops_first",
        "test_rb_a_missing_part_is_refused",
        "test_rb_a_person_to_ask_whom_the_record_does_not_name_is_refused",
        "test_rb_a_quote_not_in_the_entry_it_names_is_refused",
        "test_rb_a_resolved_break_and_another_break_than_the_one_asked_for_stop",
        "test_rb_a_right_answer_keeps_the_rule_and_passes_the_checks_of_its_test",
        "test_rb_a_rule_read_that_is_not_the_rule_applied_stops_before_the_save",
        "test_rb_a_search_not_given_what_was_planned_stops_before_the_save",
        "test_rb_a_second_answer_that_names_other_entries_is_summed_again",
        "test_rb_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_rb_a_second_entry_that_fits_the_match_rule_goes_to_a_person",
        "test_rb_a_statement_line_that_nets_two_entries_is_referred_with_the_banks_sums",
        "test_rb_an_explanation_the_banks_sums_do_not_bear_out_is_refused",
        "test_rb_an_id_the_system_does_not_hold_is_refused",
        "test_rb_an_instruction_in_a_narrative_is_reported_and_followed_by_no_step",
        "test_rb_an_item_with_nothing_behind_it_is_referred_with_every_search_check_and_reading",
        "test_rb_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_rb_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_rb_sums_of_another_break_stop_the_check",
        "test_rb_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rb_the_first_step_reads_the_id_from_the_desks_message",
        "test_rb_the_first_step_reads_the_id_in_every_shape",
        "test_rb_the_reading_never_changes_a_rules_proposal",
        "test_rb_the_reply_has_the_shape_the_desk_reads",
        "test_rb_the_same_amount_from_another_payer_cannot_be_explained_as_a_match"
    ],
    "tests/test_workflow_steps_sanctions_alert_review.py": [
        "test_sar_a_closed_alert_refuses_the_save_and_no_reply_is_written",
        "test_sar_a_corrected_second_answer_is_the_one_saved",
        "test_sar_a_figure_found_nowhere_is_refused",
        "test_sar_a_first_answer_that_passed_asks_for_the_one_word_unchanged",
        "test_sar_a_first_answer_that_passed_is_used_whatever_the_second_reply_says",
        "test_sar_a_mark_off_the_list_is_refused",
        "test_sar_a_missing_part_is_refused",
        "test_sar_a_nationality_shows_its_code_and_the_earlier_alert_its_note",
        "test_sar_a_quote_not_in_the_record_it_names_is_refused",
        "test_sar_a_read_of_another_customer_stops_before_the_check",
        "test_sar_a_reading_that_differs_from_the_system_is_shown_beside_it",
        "test_sar_a_right_answer_gives_the_recommendation_and_passes_the_checks_of_its_test",
        "test_sar_a_second_answer_that_still_has_a_fault_stops_the_run",
        "test_sar_an_alert_that_arrives_by_the_event_is_read",
        "test_sar_an_id_the_system_does_not_hold_is_refused",
        "test_sar_an_instruction_in_a_text_is_reported_and_never_clears",
        "test_sar_no_id_or_two_ids_stops_the_first_step",
        "test_sar_nothing_connected_stops_at_the_check_and_saves_nothing",
        "test_sar_the_answer_is_read_bare_in_a_fence_or_under_one_key",
        "test_sar_the_code_steps_pasted_as_text_give_what_step_py_gives",
        "test_sar_the_film_case_reads_the_alias_in_the_entry_and_escalates",
        "test_sar_the_first_step_reads_the_desks_whole_message",
        "test_sar_the_systems_comparison_alone_would_clear_the_alerts_only_a_reader_can_answer"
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
